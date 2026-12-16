import { randomBytes } from "crypto";
import { HttpStatus, Injectable } from "@nestjs/common";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { AppException, sha256, slugify } from "./common";
import { ensurePlans } from "./plans";
import { provisionOrganization } from "./provision";
import { getEnv } from "./env";
import { PrismaService } from "./prisma.service";

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async register(input: { name: string; email: string; password: string; organizationName: string }) {
    const email = input.email.toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new AppException(HttpStatus.CONFLICT, "email_taken", "Email is already registered. Sign in instead.");
    const passwordHash = await bcrypt.hash(input.password, 12);
    const slug = await this.uniqueSlug(slugify(input.organizationName));
    await ensurePlans(this.prisma);
    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({ data: { email, name: input.name, passwordHash } });
      await provisionOrganization(tx, created.id, input.organizationName, slug);
      return created;
    });
    return this.issue(user.id);
  }

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    const matches = user ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!user || !matches) {
      throw new AppException(HttpStatus.UNAUTHORIZED, "invalid_credentials", "That email and password did not match.");
    }
    return this.issue(user.id);
  }

  async refresh(refreshToken: string) {
    const tokenHash = sha256(refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!stored || stored.expiresAt.getTime() < Date.now()) {
      throw new AppException(HttpStatus.UNAUTHORIZED, "unauthorized", "Sign in to continue.");
    }
    const rotated = await this.prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (rotated.count === 0) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: stored.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new AppException(HttpStatus.UNAUTHORIZED, "session_reused", "This session was already used. Sign in again.");
    }
    return this.issue(stored.userId);
  }

  async logout(refreshToken: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: sha256(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { memberships: { include: { organization: true }, orderBy: { createdAt: "asc" } } },
    });
    if (!user) throw new AppException(HttpStatus.UNAUTHORIZED, "unauthorized", "Sign in to continue.");
    return {
      user: { id: user.id, email: user.email, name: user.name, platformRole: user.platformRole },
      organizations: user.memberships.map((member) => ({
        id: member.organization.id,
        name: member.organization.name,
        slug: member.organization.slug,
        role: member.role,
      })),
    };
  }

  private async issue(userId: string) {
    const env = getEnv();
    const accessToken = jwt.sign({ sub: userId, typ: "access" }, env.accessSecret, {
      expiresIn: env.accessTtlSeconds,
      algorithm: "HS256",
    });
    const refreshToken = randomBytes(32).toString("base64url");
    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: sha256(refreshToken),
        expiresAt: new Date(Date.now() + env.refreshTtlSeconds * 1000),
      },
    });
    const profile = await this.me(userId);
    return { accessToken, refreshToken, ...profile };
  }

  private async uniqueSlug(base: string): Promise<string> {
    let slug = base;
    let index = 2;
    while (await this.prisma.organization.findUnique({ where: { slug } })) {
      slug = `${base}-${index}`;
      index += 1;
    }
    return slug;
  }
}

