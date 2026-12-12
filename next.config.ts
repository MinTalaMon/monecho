import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";

const config: NextConfig = {
  turbopack: { root: fileURLToPath(new URL(".", import.meta.url)) },
  poweredByHeader: false,
  serverExternalPackages: ["@aws-sdk/client-s3"],
  // Keep permission-checked artwork out of the shared image optimizer cache.
  images: { localPatterns: [{ pathname: "/art/**", search: "" }] },
  logging: { incomingRequests: { ignore: [/\/api\/auth\//, /\/reset-password/, /\/verify-email/] } },
};

export default config;
