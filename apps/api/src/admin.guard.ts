import { CanActivate, ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { AppException, type AuthUser } from "./common";
import { PrismaService } from "./prisma.service";

@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const userId = request.user?.id;
    if (!userId) throw new AppException(HttpStatus.UNAUTHORIZED, "unauthorized", "Sign in to continue.");
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.platformRole !== "PLATFORM_ADMIN") {
      throw new AppException(HttpStatus.FORBIDDEN, "forbidden", "Platform administrator access is required.");
    }
    return true;
  }
}
