import { listeningRequest } from "@/lib/history-request";

export async function PUT(req: Request, ctx: RouteContext<"/api/listening-history/[episodeId]">) {
  return listeningRequest(req,(await ctx.params).episodeId);
}
export const DELETE = PUT;
