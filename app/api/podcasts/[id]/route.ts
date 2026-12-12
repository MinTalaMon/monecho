import { savePodcastRequest } from "@/lib/podcast-request";

export async function PATCH(request: Request, context: RouteContext<"/api/podcasts/[id]">) {
  return savePodcastRequest(request, (await context.params).id);
}
