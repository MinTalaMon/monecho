import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";

const config: NextConfig = {
  turbopack: { root: fileURLToPath(new URL(".", import.meta.url)) },
  poweredByHeader: false,
  async headers(){
    return [
      {source:"/:path*",headers:[
        {key:"X-Content-Type-Options",value:"nosniff"},
        {key:"Referrer-Policy",value:"no-referrer"},
        {key:"X-Frame-Options",value:"DENY"},
        {key:"Permissions-Policy",value:"camera=(), microphone=(), geolocation=(), payment=()"}
      ]},
      {source:"/api/:path*",headers:[
        {key:"Cache-Control",value:"private, no-store"},
        {key:"X-Robots-Tag",value:"noindex"},
        {key:"Content-Security-Policy",value:"default-src 'none'; frame-ancestors 'none'; base-uri 'none'"}
      ]}
    ];
  },
  serverExternalPackages: ["@aws-sdk/client-s3"],
  // Keep permission-checked artwork out of the shared image optimizer cache.
  images: { localPatterns: [{ pathname: "/art/**", search: "" }] },
  logging: { incomingRequests: { ignore: [/\/api\/auth\//, /\/reset-password/, /\/verify-email/] } },
};

export default config;
