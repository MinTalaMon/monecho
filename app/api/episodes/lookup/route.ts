import { listeningRequest } from "@/lib/history-request";

export function POST(req: Request) { return listeningRequest(req); }
