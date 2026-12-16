import { createHash, randomBytes } from "crypto";
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put, UseGuards } from "@nestjs/common";
import { canonicalJson, validateDocument, type ConfiguratorDocument, type ConfigurationState } from "@configurator/config-schema";
import { createDefaultState, evaluateConfiguration } from "@configurator/configuration-engine";
import { quoteConfiguration } from "@configurator/pricing-engine";
import { z } from "zod";
import { recordAudit } from "./audit";
import { AppException, AuthGuard, CurrentUser, parseBody, publicSlug, type AuthUser } from "./common";
import { EntitlementService } from "./entitlements.service";
import { getEnv } from "./env";
import { asJson, hasUnknownAssets, replaceProjection } from "./projection";
import { PrismaService } from "./prisma.service";
import { TenantService } from "./tenant.service";

const stateSchema = z.object({
  components: z.record(z.string(), z.object({ included: z.boolean() })),
  selections: z.record(z.string(), z.array(z.string())),
});

const publishSchema = z.object({
  slug: z.string().trim().toLowerCase().regex(publicSlug).min(3).max(64),
});

@Controller()
@UseGuards(AuthGuard)
export class ConfiguratorController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantService,
    private readonly entitlements: EntitlementService,
  ) {}

  @Get("configurators/:id")
  async get(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    const configurator = await this.tenant.requireConfigurator(user.id, id, "VIEWER");
    const member = await this.tenant.requireOrganization(user.id, configurator.organizationId, "VIEWER");
    const publication = await this.prisma.publication.findFirst({
      where: { configuratorId: id },
      include: { version: true },
      orderBy: { createdAt: "desc" },
    });
    const validated = validateDocument(configurator.draft);
    return {
      id: configurator.id,
      projectId: configurator.projectId,
      organizationId: configurator.organizationId,
      name: configurator.name,
      updatedAt: configurator.updatedAt.toISOString(),
      draft: validated.ok ? validated.document : configurator.draft,
      draftIssues: validated.ok ? [] : validated.issues,
      previewKey: member.role === "VIEWER" ? null : configurator.previewKey,
      publication: publication
        ? {
            id: publication.id,
            slug: publication.publicSlug,
            status: publication.status,
            versionNumber: publication.version.versionNumber,
            publishedAt: publication.publishedAt?.toISOString() ?? null,
          }
        : null,
    };
  }

  @Put("configurators/:id/draft")
  async saveDraft(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: unknown) {
    const configurator = await this.tenant.requireConfigurator(user.id, id, "EDITOR");
    const validated = validateDocument(body);
    if (!validated.ok) {
      throw new AppException(HttpStatus.BAD_REQUEST, "invalid_document", "The configuration document is invalid.", validated.issues);
    }
    if (await hasUnknownAssets(this.prisma, configurator.organizationId, validated.document)) {
      throw new AppException(HttpStatus.BAD_REQUEST, "unknown_asset", "A referenced asset is not in this organization.");
    }
    await this.entitlements.assertDocument(configurator.organizationId, validated.document);
    await this.prisma.$transaction(async (tx) => {
      await tx.configurator.update({
        where: { id },
        data: {
          name: validated.document.name,
          draft: asJson(validated.document),
          schemaVersion: validated.document.schemaVersion,
        },
      });
      await replaceProjection(tx, id, configurator.organizationId, validated.document);
    });
    return { ...(await this.get(user, id)), ...priceReport(validated.document, createDefaultState(validated.document)) };
  }

  @Post("configurators/:id/quote")
  @HttpCode(HttpStatus.OK)
  async quote(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: unknown) {
    const configurator = await this.tenant.requireConfigurator(user.id, id, "VIEWER");
    const validated = validateDocument(configurator.draft);
    if (!validated.ok) throw new AppException(HttpStatus.BAD_REQUEST, "invalid_document", "The saved document is invalid.", validated.issues);
    const state = parseBody(z.object({ state: stateSchema }), body).state;
    return priceReport(validated.document, state);
  }

  @Get("configurators/:id/versions")
  async versions(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    await this.tenant.requireConfigurator(user.id, id, "VIEWER");
    const versions = await this.prisma.configuratorVersion.findMany({
      where: { configuratorId: id },
      orderBy: { versionNumber: "desc" },
      take: 50,
    });
    return {
      versions: versions.map((version) => ({
        id: version.id,
        versionNumber: version.versionNumber,
        contentHash: version.contentHash,
        createdAt: version.createdAt.toISOString(),
      })),
    };
  }

  @Post("configurators/:id/preview-link")
  @HttpCode(HttpStatus.OK)
  async previewLink(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    const configurator = await this.tenant.requireConfigurator(user.id, id, "EDITOR");
    const previewKey = configurator.previewKey ?? randomBytes(24).toString("base64url");
    if (!configurator.previewKey) {
      await this.prisma.configurator.update({ where: { id }, data: { previewKey } });
    }
    return { previewKey, url: `${getEnv().publicAppUrl}/preview/${previewKey}` };
  }

  @Post("configurators/:id/publications")
  async publish(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: unknown) {
    const configurator = await this.tenant.requireConfigurator(user.id, id, "ADMIN");
    const input = parseBody(publishSchema, body);
    const validated = validateDocument(configurator.draft);
    if (!validated.ok) {
      throw new AppException(HttpStatus.BAD_REQUEST, "invalid_document", "Fix the document before publishing.", validated.issues);
    }
    const existing = await this.prisma.publication.findFirst({ where: { configuratorId: id } });
    if (existing && existing.publicSlug !== input.slug) {
      throw new AppException(HttpStatus.CONFLICT, "slug_locked", "The public link stays the same when you publish another version.");
    }
    await this.entitlements.assertDocument(configurator.organizationId, validated.document);
    await this.entitlements.assertCanPublish(configurator.organizationId, id);
    const taken = await this.prisma.publication.findUnique({ where: { publicSlug: input.slug } });
    if (taken && taken.configuratorId !== id) {
      throw new AppException(HttpStatus.CONFLICT, "slug_taken", "That public link is already in use.");
    }
    const hash = createHash("sha256").update(canonicalJson(validated.document)).digest("hex");
    const publication = await this.prisma.$transaction(async (tx) => {
      const latest = await tx.configuratorVersion.aggregate({ where: { configuratorId: id }, _max: { versionNumber: true } });
      const version = await tx.configuratorVersion.create({
        data: {
          configuratorId: id,
          versionNumber: (latest._max.versionNumber ?? 0) + 1,
          document: asJson(validated.document),
          contentHash: hash,
          createdById: user.id,
        },
      });
      if (existing) {
        return tx.publication.update({
          where: { id: existing.id },
          data: { versionId: version.id, status: "ACTIVE", publicSlug: input.slug, publishedAt: new Date(), unpublishedAt: null },
          include: { version: true },
        });
      }
      return tx.publication.create({
        data: {
          configuratorId: id,
          versionId: version.id,
          organizationId: configurator.organizationId,
          publicSlug: input.slug,
          status: "ACTIVE",
          publishedAt: new Date(),
        },
        include: { version: true },
      });
    });
    await recordAudit(this.prisma, {
      organizationId: configurator.organizationId,
      actorUserId: user.id,
      action: "configurator.published",
      entityType: "publication",
      entityId: publication.id,
      metadata: { slug: publication.publicSlug, versionNumber: publication.version.versionNumber },
    });
    const url = `${getEnv().publicAppUrl}/${publication.publicSlug}`;
    return {
      id: publication.id,
      slug: publication.publicSlug,
      status: publication.status,
      versionNumber: publication.version.versionNumber,
      publishedAt: publication.publishedAt?.toISOString() ?? null,
      url,
      embedUrl: `${getEnv().publicAppUrl}/embed/${publication.publicSlug}`,
      embedHtml: `<iframe src="${getEnv().publicAppUrl}/embed/${publication.publicSlug}" title="${escapeHtml(validated.document.name)}" style="width:100%;height:720px;border:0"></iframe>`,
    };
  }

  @Post("configurators/:id/unpublish")
  @HttpCode(HttpStatus.OK)
  async unpublish(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    await this.tenant.requireConfigurator(user.id, id, "ADMIN");
    const publication = await this.prisma.publication.findFirst({ where: { configuratorId: id, status: "ACTIVE" } });
    if (!publication) throw new AppException(HttpStatus.NOT_FOUND, "not_found", "This configurator is not published.");
    await this.prisma.publication.update({ where: { id: publication.id }, data: { status: "UNPUBLISHED", unpublishedAt: new Date() } });
    return { ok: true };
  }
}

export function priceReport(document: ConfiguratorDocument, state: ConfigurationState) {
  const evaluation = evaluateConfiguration(document, state);
  const priced = quoteConfiguration(document, evaluation.state);
  if (!priced.ok) {
    throw new AppException(HttpStatus.BAD_REQUEST, "price_failed", "The price could not be calculated.", priced.issues);
  }
  return { state: evaluation.state, violations: evaluation.violations, quote: priced.quote };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character] ?? character);
}
