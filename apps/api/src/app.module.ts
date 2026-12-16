import { Module } from "@nestjs/common";
import { Controller, Get } from "@nestjs/common";
import { AccountController } from "./account.controller";
import { AdminController } from "./admin.controller";
import { PlatformAdminGuard } from "./admin.guard";
import { AssetController } from "./asset.controller";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { CatalogController } from "./catalog.controller";
import { ConfiguratorController } from "./configurator.controller";
import { EntitlementService } from "./entitlements.service";
import { PrismaService } from "./prisma.service";
import { PublicController } from "./public.controller";
import { TenantService } from "./tenant.service";

@Controller("health")
class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { ok: true };
  }
}

@Module({
  controllers: [
    HealthController,
    AuthController,
    CatalogController,
    ConfiguratorController,
    AssetController,
    PublicController,
    AccountController,
    AdminController,
  ],
  providers: [PrismaService, AuthService, TenantService, EntitlementService, PlatformAdminGuard],
})
export class AppModule {}
