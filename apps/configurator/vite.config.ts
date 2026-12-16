import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const packages = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../packages");

function source(name: string) {
  return { find: new RegExp(`^@configurator/${name}$`), replacement: path.join(packages, name, "src/index.ts") };
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    dedupe: ["react", "react-dom", "three"],
    alias: [
      source("config-schema"),
      source("configuration-engine"),
      source("pricing-engine"),
      source("sdk"),
      source("three-engine"),
      source("ui"),
    ],
  },
  server: {
    host: "127.0.0.1",
    port: 5174,
    headers: {
      "Content-Security-Policy": "frame-ancestors *",
    },
    proxy: { "/api": "http://127.0.0.1:3000" },
  },
  build: {
    chunkSizeWarningLimit: 1600,
  },
  preview: {
    headers: {
      "Content-Security-Policy": "frame-ancestors *",
    },
  },
});
