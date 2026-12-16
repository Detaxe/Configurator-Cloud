export type Env = {
  port: number;
  databaseUrl: string;
  accessSecret: string;
  refreshSecret: string;
  accessTtlSeconds: number;
  refreshTtlSeconds: number;
  webOrigin: string;
  configuratorOrigin: string;
  publicAppUrl: string;
  assetStorage: "local" | "s3";
  assetLocalDir: string;
  s3?: {
    endpoint: string;
    region: string;
    bucket: string;
    accessKey: string;
    secretKey: string;
  };
  seedDemo: boolean;
  seedDemoPassword: string;
};

let cached: Env | undefined;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const accessSecret = required(source, "JWT_ACCESS_SECRET");
  const refreshSecret = required(source, "JWT_REFRESH_SECRET");
  if (accessSecret.length < 32 || refreshSecret.length < 32) {
    throw new Error("JWT secrets must be at least 32 characters.");
  }
  const assetStorage = source.ASSET_STORAGE === "s3" ? "s3" : "local";
  const env: Env = {
    port: numberFrom(source.PORT, 3000),
    databaseUrl: required(source, "DATABASE_URL"),
    accessSecret,
    refreshSecret,
    accessTtlSeconds: numberFrom(source.JWT_ACCESS_TTL, 60 * 15),
    refreshTtlSeconds: numberFrom(source.JWT_REFRESH_TTL, 60 * 60 * 24 * 30),
    webOrigin: source.WEB_ORIGIN ?? "http://localhost:5173",
    configuratorOrigin: source.CONFIGURATOR_ORIGIN ?? "http://localhost:5174",
    publicAppUrl: (source.PUBLIC_APP_URL ?? "http://localhost:5174").replace(/\/$/, ""),
    assetStorage,
    assetLocalDir: source.ASSET_LOCAL_DIR ?? "data/assets",
    seedDemo: source.SEED_DEMO === "true",
    seedDemoPassword: source.SEED_DEMO_PASSWORD ?? "studio-demo-pass",
  };
  if (assetStorage === "s3") {
    env.s3 = {
      endpoint: required(source, "S3_ENDPOINT"),
      region: source.S3_REGION ?? "us-east-1",
      bucket: required(source, "S3_BUCKET"),
      accessKey: required(source, "S3_ACCESS_KEY"),
      secretKey: required(source, "S3_SECRET_KEY"),
    };
  }
  cached = env;
  return env;
}

export function getEnv(): Env {
  return cached ?? loadEnv();
}

function required(source: NodeJS.ProcessEnv, key: string): string {
  const value = source[key];
  if (!value) throw new Error(`Missing environment variable ${key}.`);
  return value;
}

function numberFrom(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}
