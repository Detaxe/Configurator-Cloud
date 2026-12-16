import "dotenv/config";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { NextFunction, Request, Response } from "express";
import helmet from "helmet";
import { AppModule } from "./app.module";
import { AllExceptionsFilter } from "./common";
import { getEnv, loadEnv } from "./env";

export async function createApp() {
  loadEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
    logger: process.env.VITEST ? false : ["error", "warn", "log"],
  });
  app.useBodyParser("json", { limit: "2mb" });
  app.useBodyParser("urlencoded", { extended: false, limit: "2mb" });
  const env = getEnv();
  app.use((request: Request, response: Response, next: NextFunction) => {
    const started = Date.now();
    response.on("finish", () => {
      const path = request.originalUrl.split("?")[0] ?? request.originalUrl;
      console.log(
        JSON.stringify({
          level: "info",
          msg: "request",
          method: request.method,
          path,
          status: response.statusCode,
          ms: Date.now() - started,
        }),
      );
    });
    next();
  });
  app.setGlobalPrefix("api");
  app.enableCors({ origin: [...splitOrigins(env.webOrigin), ...splitOrigins(env.configuratorOrigin)], credentials: false });
  app.use(helmet());
  app.useGlobalFilters(new AllExceptionsFilter());
  return app;
}

async function bootstrap(): Promise<void> {
  const app = await createApp();
  await app.listen(getEnv().port);
}

function splitOrigins(value: string): string[] {
  return value.split(",").map((origin) => origin.trim()).filter((origin) => origin.length > 0);
}

if (require.main === module) {
  bootstrap().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
