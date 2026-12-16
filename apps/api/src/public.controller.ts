import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { validateDocument, type ConfiguratorDocument } from "@configurator/config-schema";
import { z } from "zod";
import { recordAudit } from "./audit";
import { AppException, clientKey, consumeRate, isUniqueViolation, parseBody, sha256 } from "./common";
import { priceReport } from "./configurator.controller";
import { EntitlementService } from "./entitlements.service";
import { getEnv } from "./env";
import { asJson } from "./projection";
import { PrismaService } from "./prisma.service";

const stateSchema = z.object({
  components: z.record(z.string(), z.object({ included: z.boolean() })),
  selections: z.record(z.string(), z.array(z.string())),
});

const leadSchema = z.object({
  state: stateSchema,
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(180),
  phone: z.string().trim().max(40).optional(),
  message: z.string().trim().max(2000).optional(),
});

@Controller("public")
export class PublicController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementService,
  ) {}

  @Get("configurators/:slug")
  async published(@Req() request: Request, @Param("slug") slug: string) {
    const publication = await this.active(slug);
    await this.recordView(request, publication);
    const capabilities = await this.capabilities(publication.organizationId, true);
    return this.payload(publication.organization.name, publication.publicSlug, publication.version.versionNumber, publication.version.id, publication.version.document, capabilities);
  }

  @Post("configurators/:slug/quote")
  @HttpCode(HttpStatus.OK)
  async quote(@Param("slug") slug: string, @Body() body: unknown) {
    const publication = await this.active(slug);
    const document = this.document(publication.version.document);
    return priceReport(document, parseBody(z.object({ state: stateSchema }), body).state);
  }

  @Post("configurators/:slug/leads")
  async lead(@Req() request: Request, @Param("slug") slug: string, @Body() body: unknown) {
    await consumeRate(this.prisma, clientKey(request, "lead"), 20, 60_000);
    const publication = await this.active(slug);
    await this.entitlements.assertCanAcceptLead(publication.organizationId);
    const input = parseBody(leadSchema, body);
    const document = this.document(publication.version.document);
    const priced = priceReport(document, input.state);
    if (priced.violations.length > 0) {
      throw new AppException(HttpStatus.UNPROCESSABLE_ENTITY, "invalid_configuration", "Choose a valid configuration before sending the request.", priced.violations);
    }
    const saved = await this.prisma.customerConfiguration.create({
      data: {
        publicationId: publication.id,
        versionId: publication.versionId,
        state: asJson(priced.state),
        priceMinor: priced.quote.totalMinor,
        currency: priced.quote.currency,
        quote: asJson(priced.quote),
        lead: {
          create: {
            organizationId: publication.organizationId,
            publicationId: publication.id,
            name: input.name,
            email: input.email.toLowerCase(),
            phone: input.phone ?? null,
            message: input.message ?? "",
          },
        },
      },
      include: { lead: true },
    });
    if (saved.lead) {
      await this.prisma.usageEvent.create({
        data: {
          organizationId: publication.organizationId,
          metric: "LEAD_CREATED",
          subjectType: "lead",
          subjectId: saved.lead.id,
        },
      });
      await recordAudit(this.prisma, {
        organizationId: publication.organizationId,
        action: "lead.created",
        entityType: "lead",
        entityId: saved.lead.id,
        metadata: { publicationId: publication.id },
      });
    }
    return {
      id: saved.lead?.id,
      totalMinor: priced.quote.totalMinor,
      currency: priced.quote.currency,
      lines: priced.quote.lines,
    };
  }

  @Get("preview/:previewKey")
  async preview(@Param("previewKey") previewKey: string) {
    const configurator = await this.prisma.configurator.findUnique({
      where: { previewKey },
      include: { organization: true },
    });
    if (!configurator) throw new AppException(HttpStatus.NOT_FOUND, "not_found", "This preview link is not available.");
    const document = this.document(configurator.draft);
    const capabilities = await this.capabilities(configurator.organizationId, false);
    return {
      organizationName: configurator.organization.name,
      slug: null,
      versionNumber: null,
      versionId: null,
      preview: true,
      document,
      capabilities,
    };
  }

  @Post("preview/:previewKey/quote")
  @HttpCode(HttpStatus.OK)
  async previewQuote(@Param("previewKey") previewKey: string, @Body() body: unknown) {
    const configurator = await this.prisma.configurator.findUnique({ where: { previewKey } });
    if (!configurator) throw new AppException(HttpStatus.NOT_FOUND, "not_found", "This preview link is not available.");
    return priceReport(this.document(configurator.draft), parseBody(z.object({ state: stateSchema }), body).state);
  }

  private async active(slug: string) {
    const publication = await this.prisma.publication.findUnique({
      where: { publicSlug: slug },
      include: { version: true, organization: true },
    });
    if (!publication || publication.status !== "ACTIVE") {
      throw new AppException(HttpStatus.NOT_FOUND, "not_found", "This configurator is not published.");
    }
    return publication;
  }

  private document(value: unknown): ConfiguratorDocument {
    const validated = validateDocument(value);
    if (!validated.ok) throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "invalid_document", "The published document is invalid.");
    return validated.document;
  }

  private payload(
    organizationName: string,
    slug: string,
    versionNumber: number,
    versionId: string,
    value: unknown,
    capabilities: { leads: boolean; showBranding: boolean; brandingHref: string },
  ) {
    return {
      organizationName,
      slug,
      versionNumber,
      versionId,
      preview: false,
      document: this.document(value),
      capabilities,
    };
  }

  private async capabilities(organizationId: string, leads: boolean) {
    const entitlement = await this.entitlements.context(organizationId);
    return {
      leads: leads && entitlement.features.leads,
      showBranding: !entitlement.features.removeBranding,
      brandingHref: getEnv().webOrigin.split(",")[0]?.trim() || "http://localhost:5173",
    };
  }

  private async recordView(request: Request, publication: { id: string; organizationId: string }) {
    const day = new Date().toISOString().slice(0, 10);
    const dedupeKey = sha256(`${publication.id}|${day}|${request.ip ?? ""}|${request.header("user-agent") ?? ""}`);
    try {
      await this.prisma.usageEvent.create({
        data: {
          organizationId: publication.organizationId,
          metric: "CONFIGURATOR_VIEW",
          subjectType: "publication",
          subjectId: publication.id,
          dedupeKey,
        },
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }
  }
}
