import { episodeMedia } from "@/lib/episode-media";

export async function GET(_request: Request, context: RouteContext<"/api/episodes/[id]/playback">) {
  return episodeMedia((await context.params).id, true);
}
