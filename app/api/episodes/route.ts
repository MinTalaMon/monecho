import { episodeRequest } from "@/lib/episode-request";

export function POST(request: Request) {
  return episodeRequest(request);
}
