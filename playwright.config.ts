import { defineConfig } from "@playwright/test";
import { randomBytes } from "node:crypto";

const baseURL = "http://127.0.0.1:3179";

export default defineConfig({
  testDir: "./tests/e2e",
  use: { baseURL, actionTimeout: 12_000, channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
  webServer: {
    command: "node --import ./tests/e2e/memory-storage.mjs node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3179",
    url: baseURL,
    reuseExistingServer: false,
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL || "",
      BETTER_AUTH_URL: baseURL,
      BETTER_AUTH_SECRET: randomBytes(48).toString("base64url"),
      RESEND_API_KEY: "test-local-mail-only",
      EMAIL_FROM: "accounts@example.test",
      RESEND_BASE_URL: "http://127.0.0.1:3180",
      R2_ACCOUNT_ID: randomBytes(16).toString("hex"),
      R2_ACCESS_KEY_ID: randomBytes(16).toString("hex"),
      R2_SECRET_ACCESS_KEY: randomBytes(32).toString("hex"),
      R2_BUCKET_NAME: "in-memory-test-only",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
