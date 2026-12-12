import { getAuth } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const forms = new Set(["sign-up/email", "sign-in/email", "sign-out", "send-verification-email",
  "request-password-reset", "reset-password"]);

async function handle(request: Request, context: RouteContext<"/api/auth/[...all]">) {
  const { all } = await context.params;
  const path = all.join("/");
  const callback = request.method === "GET" && (path === "verify-email" ||
    (all.length === 2 && all[0] === "reset-password"));
  const privateHeaders = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
  if (!callback && !(request.method === "POST" && forms.has(path))) {
    return new Response(null, { status: 404, headers: privateHeaders });
  }
  try {
    const response = await getAuth().handler(request);
    const headers = new Headers(response.headers);
    headers.delete("content-length");
    for (const [key, value] of Object.entries(privateHeaders)) headers.set(key, value);
    if (callback && response.status < 400) return new Response(response.body, { status: response.status, headers });
    // The browser uses HttpOnly cookies. It needs only an outcome, never the adapter's session JSON.
    if (response.ok) return Response.json({ ok: true }, { headers });
    const error = await response.json().catch(() => null);
    const code = error?.code === "EMAIL_NOT_VERIFIED" ? "EMAIL_NOT_VERIFIED" : "REQUEST_FAILED";
    return Response.json({ code }, { status: response.status, headers });
  } catch {
    return Response.json({ code: "UNAVAILABLE" }, { status: 503, headers: privateHeaders });
  }
}

export { handle as GET, handle as POST };
