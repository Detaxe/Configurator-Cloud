import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    fileParallelism: false,
    hookTimeout: 60_000,
    testTimeout: 60_000,
    env: {
      DATABASE_URL: "postgresql://configurator:configurator@127.0.0.1:5432/configurator_test",
      JWT_ACCESS_SECRET: "test-access-secret-with-32-characters",
      JWT_REFRESH_SECRET: "test-refresh-secret-with-32-characters",
      WEB_ORIGIN: "http://localhost:5173",
      CONFIGURATOR_ORIGIN: "http://localhost:5174",
      PUBLIC_APP_URL: "http://localhost:5174",
      ASSET_STORAGE: "local",
      ASSET_LOCAL_DIR: "data/test-assets",
      SEED_DEMO: "false",
      PORT: "0",
    },
  },
});
