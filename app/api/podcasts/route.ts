import { savePodcastRequest } from "@/lib/podcast-request";

export function POST(request: Request) {
  return savePodcastRequest(request);
}
