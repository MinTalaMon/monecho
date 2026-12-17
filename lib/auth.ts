import { siteOrigin } from "./site.ts";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { z } from "zod";
import { getPool } from "./db.ts";
import { emailConfigured, sendAccountEmail } from "./email.ts";
import { displayName } from "./validations/profile.ts";

const mailPaths = new Set(["/sign-up/email", "/send-verification-email", "/request-password-reset"]);

export function createAuth() {
  const url = new URL(siteOrigin());
  const secret = z.string().min(32).parse(process.env.BETTER_AUTH_SECRET);
  return betterAuth({
    appName: "MonEcho",
    baseURL: url.origin, secret,
    database: getPool(),
    user: { additionalFields: { role: { type: "string", input: false, required: true, defaultValue: "user" } } },
    emailAndPassword: {
      enabled: true, requireEmailVerification: true, autoSignIn: false,
      minPasswordLength: 12, maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 1800, revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, url }) => sendAccountEmail({ purpose: "reset", to: user.email, url }),
    },
    emailVerification: {
      sendOnSignUp: true, sendOnSignIn: false, expiresIn: 3600,
      sendVerificationEmail: ({ user, url }) => sendAccountEmail({ purpose: "verify", to: user.email, url }),
    },
    session: { expiresIn: 60 * 60 * 24 * 7, disableSessionRefresh: true },
    verification: { storeIdentifier: "hashed" },
    rateLimit: { enabled: true, storage: "database", window: 60, max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 8 },
        "/sign-up/email": { window: 60, max: 5 },
        "/send-verification-email": { window: 60, max: 3 },
        "/request-password-reset": { window: 60, max: 3 },
      },
    },
    advanced: {
      cookiePrefix: "monecho", useSecureCookies: url.protocol === "https:",
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
      ipAddress: { ipAddressHeaders: [] },
    },
    logger: { level: "warn", log: (level) => console.warn(JSON.stringify({area:"auth",level})) },
    databaseHooks: {
      session: { create: { before: async session=>{
        const result=await getPool().query('SELECT id FROM "user" WHERE id=$1 AND NOT suspended',[session.userId]);
        if(!result.rowCount) throw new APIError("FORBIDDEN",{message:"Sign in unavailable."});
      }}},
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (mailPaths.has(ctx.path) && !emailConfigured()) {
          throw new APIError("SERVICE_UNAVAILABLE", { message: "Account email is temporarily unavailable." });
        }
        if (ctx.path === "/sign-up/email") {
          const name = displayName.safeParse(ctx.body?.name);
          if (!name.success || ctx.body?.image || ctx.body?.role !== undefined) {
            throw new APIError("BAD_REQUEST", { message: "Check your registration details." });
          }
          return { context: { body: { ...ctx.body, name: name.data } } };
        }
      }),
    },
  });
}

let instance: ReturnType<typeof createAuth> | undefined;
export function getAuth() {
  return instance ??= createAuth();
}
