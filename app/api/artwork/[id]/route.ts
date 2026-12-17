import {publicPodcast} from "@/lib/episodes";
import { currentUser } from "@/lib/session";
import { getPool } from "@/lib/db";
import { getCover } from "@/lib/storage";

export async function GET(_request: Request, context: RouteContext<"/api/artwork/[id]">) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  try {
    const { id } = await context.params;
    const user = await currentUser();
    const owner = user && user.publishing!=="suspended" && ["creator", "admin"].includes(user.role) ? user.id : null;
    const { rows } = await getPool().query<{ cover_image_key: string }>(`
      SELECT p.cover_image_key FROM podcasts p JOIN creators c ON c.id=p.creator_id
      WHERE p.id=$1 AND ((${publicPodcast}) OR c.user_id=$2)`, [id, owner]);
    if (!rows[0]?.cover_image_key) return new Response(null, { status: 404, headers });
    const bytes = await getCover(rows[0].cover_image_key);
    return new Response(Buffer.from(bytes), { headers: { ...headers, "Content-Type": "image/webp" } });
  } catch { return new Response(null, { status: 503, headers }); }
}
