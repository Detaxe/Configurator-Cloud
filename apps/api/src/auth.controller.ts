import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { AuthService } from "./auth.service";
import { AuthGuard, clientKey, consumeRate, CurrentUser, parseBody, type AuthUser } from "./common";
import { PrismaService } from "./prisma.service";

const credentials = {
  email: z.string().trim().email().max(180),
  password: z.string().min(10).max(200),
};

const registerSchema = z.object({
  name: z.string().trim().min(1).max(120),
  organizationName: z.string().trim().min(1).max(120),
  ...credentials,
});

const loginSchema = z.object(credentials);
const refreshSchema = z.object({ refreshToken: z.string().min(20) });

@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
  ) {}

  @Post("register")
  async register(@Req() request: Request, @Body() body: unknown) {
    await consumeRate(this.prisma, clientKey(request, "register"), 10, 60_000);
    return this.auth.register(parseBody(registerSchema, body));
  }

  @Post("login")
  @HttpCode(HttpStatus.OK)
  async login(@Req() request: Request, @Body() body: unknown) {
    await consumeRate(this.prisma, clientKey(request, "login"), 10, 60_000);
    const input = parseBody(loginSchema, body);
    return this.auth.login(input.email, input.password);
  }

  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  refresh(@Body() body: unknown) {
    return this.auth.refresh(parseBody(refreshSchema, body).refreshToken);
  }

  @Post("logout")
  @HttpCode(HttpStatus.OK)
  async logout(@Body() body: unknown) {
    await this.auth.logout(parseBody(refreshSchema, body).refreshToken);
    return { ok: true };
  }

  @Get("me")
  @UseGuards(AuthGuard)
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }
}
