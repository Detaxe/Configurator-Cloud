import { createHash } from "crypto";
import {
  CanActivate,
  createParamDecorator,
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request, Response } from "express";
import jwt from "jsonwebtoken";
import { ZodType } from "zod";
import { getEnv } from "./env";

export class AppException extends HttpException {
  constructor(status: HttpStatus, code: string, message: string, details?: unknown) {
    super({ error: { code, message, details } }, status);
  }
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    if (exception instanceof AppException || exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === "object" && body && "error" in body) {
        response.status(status).json(body);
        return;
      }
      const message = typeof body === "string" ? body : "Request failed.";
      response.status(status).json({
        error: { code: status === 401 ? "unauthorized" : "http_error", message },
      });
      return;
    }
    const code = typeof exception === "object" && exception && "code" in exception ? String(exception.code) : "";
    if (code === "LIMIT_FILE_SIZE") {
      response.status(413).json({ error: { code: "file_too_large", message: "Files must be 40 MB or smaller." } });
      return;
    }
    console.error(exception);
    response.status(500).json({ error: { code: "internal", message: "Something went wrong." } });
  }
}

export type AuthUser = { id: string };

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  const request = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();
  if (!request.user) throw new UnauthorizedException();
  return request.user;
});

@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const header = request.header("authorization") ?? "";
    const match = /^Bearer\s+(\S+)$/.exec(header);
    if (!match?.[1]) throw new AppException(HttpStatus.UNAUTHORIZED, "unauthorized", "Sign in to continue.");
    request.user = verifyAccessToken(match[1]);
    return true;
  }
}

export function verifyAccessToken(token: string): AuthUser {
  try {
    const payload = jwt.verify(token, getEnv().accessSecret, { algorithms: ["HS256"] });
    const claims = typeof payload === "string" ? null : (payload as Record<string, unknown>);
    if (!claims || claims.typ !== "access" || typeof claims.sub !== "string") {
      throw new Error("invalid");
    }
    return { id: claims.sub };
  } catch {
    throw new AppException(HttpStatus.UNAUTHORIZED, "unauthorized", "Sign in to continue.");
  }
}

export function parseBody<T>(schema: ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      "invalid_body",
      "Request body is invalid.",
      result.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
    );
  }
  return result.data;
}

const buckets = new Map<string, { count: number; reset: number }>();

export function consumeRate(key: string, limit: number, windowMs: number): void {
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || current.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return;
  }
  if (current.count >= limit) {
    throw new AppException(HttpStatus.TOO_MANY_REQUESTS, "rate_limited", "Too many requests. Wait a moment and try again.");
  }
  current.count += 1;
}

export function clientKey(request: Request, name: string): string {
  return `${name}:${request.ip ?? "unknown"}`;
}

export function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "studio";
}

export const publicSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
