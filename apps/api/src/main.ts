import "dotenv/config";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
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
