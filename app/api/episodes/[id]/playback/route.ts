import { episodeMedia } from "@/lib/episode-media";

export async function GET(request: Request, context: RouteContext<"/api/episodes/[id]/playback">) {
  return episodeMedia((await context.params).id, true, new URL(request.url).searchParams.get("preview") === "1");
}
