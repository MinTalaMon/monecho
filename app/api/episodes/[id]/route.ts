import { episodeRequest } from "@/lib/episode-request";

export async function POST(request: Request, context: RouteContext<"/api/episodes/[id]">) {
  return episodeRequest(request, (await context.params).id);
}
