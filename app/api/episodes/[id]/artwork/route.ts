import { episodeMedia } from "@/lib/episode-media";

export async function GET(_request: Request, context: RouteContext<"/api/episodes/[id]/artwork">) {
  return episodeMedia((await context.params).id, false);
}
