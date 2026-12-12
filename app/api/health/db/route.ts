import { getPool } from "../../../../lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    await getPool().query("SELECT 1");
    return Response.json({ database: "available" }, { headers });
  } catch {
    return Response.json({ database: "unavailable" }, { status: 503, headers });
  }
}
