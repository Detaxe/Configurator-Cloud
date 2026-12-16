import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  use: {
    launchOptions: {
      executablePath: process.env.CHROME_PATH ?? "/usr/local/bin/google-chrome",
      args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-gl=angle"],
    },
  },
  webServer: [
    {
      command: "pnpm --filter @configurator/api start",
      port: 3000,
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      command: "pnpm --filter @configurator/configurator dev",
      port: 5174,
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      command: "pnpm --filter @configurator/web dev",
      port: 5173,
      reuseExistingServer: true,
      timeout: 60_000,
    },
  ],
});
