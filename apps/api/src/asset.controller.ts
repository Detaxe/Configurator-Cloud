import { createHash, randomBytes } from "crypto";
import path from "path";
import { Controller, Delete, Get, HttpStatus, Param, Post, Res, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { memoryStorage } from "multer";
import { AppException, AuthGuard, CurrentUser, type AuthUser } from "./common";
import { EntitlementService } from "./entitlements.service";
import { collectAssetIds, validateDocument } from "@configurator/config-schema";
import { PrismaService } from "./prisma.service";
import { createStorage, sniffAsset, type ObjectStorage } from "./storage";
import { TenantService } from "./tenant.service";

@Controller()
export class AssetController {
  private readonly storage: ObjectStorage = createStorage();

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantService,
    private readonly entitlements: EntitlementService,
  ) {}

  @Get("organizations/:orgId/assets")
  @UseGuards(AuthGuard)
  async list(@CurrentUser() user: AuthUser, @Param("orgId") orgId: string) {
    await this.tenant.requireOrganization(user.id, orgId, "VIEWER");
    const assets = await this.prisma.asset.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return { assets: assets.map(serializeAsset) };
  }

  @Post("organizations/:orgId/assets")
  @UseGuards(AuthGuard)
  @UseInterceptors(FileInterceptor("file", { storage: memoryStorage(), limits: { fileSize: 40 * 1024 * 1024 } }))
  async upload(@CurrentUser() user: AuthUser, @Param("orgId") orgId: string, @UploadedFile() file?: Express.Multer.File) {
    await this.tenant.requireOrganization(user.id, orgId, "EDITOR");
    if (!file || file.size === 0) throw new AppException(HttpStatus.BAD_REQUEST, "empty_file", "Choose a GLB model or an image.");
    const sniffed = sniffAsset(file.buffer);
    if (!sniffed) {
      throw new AppException(HttpStatus.BAD_REQUEST, "unsupported_file", "Upload a GLB model, or a PNG, JPEG, or WebP image.");
    }
    await this.entitlements.assertCanUpload(orgId, file.size, sniffed.kind);
    const asset = await this.prisma.asset.create({
      data: {
        organizationId: orgId,
        kind: sniffed.kind,
        filename: path.basename(file.originalname || "asset").slice(0, 180),
        mimeType: sniffed.mimeType,
        byteSize: file.size,
        storageKey: `pending/${randomBytes(16).toString("hex")}`,
        checksum: createHash("sha256").update(file.buffer).digest("hex"),
      },
    });
    const storageKey = `${orgId}/${asset.id}${sniffed.extension}`;
    try {
      await this.storage.put(storageKey, file.buffer, sniffed.mimeType);
    } catch (error) {
      await this.prisma.asset.delete({ where: { id: asset.id } });
      throw error;
    }
    const saved = await this.prisma.asset.update({ where: { id: asset.id }, data: { storageKey } });
    return serializeAsset(saved);
  }

  @Get("assets/:id")
  @UseGuards(AuthGuard)
  async meta(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    const asset = await this.prisma.asset.findUnique({ where: { id } });
    if (!asset) throw new AppException(HttpStatus.NOT_FOUND, "not_found", "Asset not found.");
    await this.tenant.requireOrganization(user.id, asset.organizationId, "VIEWER");
    return serializeAsset(asset);
  }

  @Get("assets/:id/content")
  @UseGuards(AuthGuard)
  async content(@CurrentUser() user: AuthUser, @Param("id") id: string, @Res() response: Response) {
    const asset = await this.prisma.asset.findUnique({ where: { id } });
    if (!asset) throw new AppException(HttpStatus.NOT_FOUND, "not_found", "Asset not found.");
    await this.tenant.requireOrganization(user.id, asset.organizationId, "VIEWER");
    await this.send(asset.storageKey, asset.mimeType, asset.byteSize, response, "private, max-age=3600");
  }

  @Delete("assets/:id")
  @UseGuards(AuthGuard)
  async remove(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    const asset = await this.prisma.asset.findUnique({ where: { id } });
    if (!asset) throw new AppException(HttpStatus.NOT_FOUND, "not_found", "Asset not found.");
    await this.tenant.requireOrganization(user.id, asset.organizationId, "EDITOR");
    const drafts = await this.prisma.configurator.findMany({ where: { organizationId: asset.organizationId }, select: { draft: true } });
    const referenced = drafts.some((item) => {
      const validated = validateDocument(item.draft);
      return validated.ok && collectAssetIds(validated.document).includes(asset.id);
    });
    if (referenced) throw new AppException(HttpStatus.CONFLICT, "asset_in_use", "This file is used by a configurator.");
    await this.storage.delete(asset.storageKey);
    await this.prisma.asset.delete({ where: { id: asset.id } });
    return { ok: true };
  }

  @Get("public/assets/:id/content")
  async publicContent(@Param("id") id: string, @Res() response: Response) {
    const asset = await this.prisma.asset.findUnique({ where: { id } });
    if (!asset || !(await this.isPublic(asset.id, asset.organizationId))) {
      throw new AppException(HttpStatus.NOT_FOUND, "not_found", "Asset not found.");
    }
    await this.send(asset.storageKey, asset.mimeType, asset.byteSize, response, "public, max-age=86400");
  }

  private async send(storageKey: string, mimeType: string, byteSize: number, response: Response, cache: string) {
    const body = await this.storage.get(storageKey);
    if (!body) throw new AppException(HttpStatus.NOT_FOUND, "not_found", "Asset file is missing.");
    response.setHeader("Content-Type", mimeType);
    response.setHeader("Content-Length", byteSize);
    response.setHeader("Cache-Control", cache);
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.send(body);
  }

  private async isPublic(assetId: string, organizationId: string): Promise<boolean> {
    const publications = await this.prisma.publication.findMany({
      where: { organizationId, status: "ACTIVE" },
      include: { version: true },
    });
    if (publications.some((item) => documentUses(item.version.document, assetId))) return true;
    const previews = await this.prisma.configurator.findMany({
      where: { organizationId, previewKey: { not: null } },
      select: { draft: true },
    });
    return previews.some((item) => documentUses(item.draft, assetId));
  }
}

function documentUses(value: unknown, assetId: string): boolean {
  const validated = validateDocument(value);
  return validated.ok && collectAssetIds(validated.document).includes(assetId);
}

function serializeAsset(asset: { id: string; kind: string; filename: string; mimeType: string; byteSize: number; createdAt: Date }) {
  return {
    id: asset.id,
    kind: asset.kind,
    filename: asset.filename,
    mimeType: asset.mimeType,
    byteSize: asset.byteSize,
    createdAt: asset.createdAt.toISOString(),
  };
}
