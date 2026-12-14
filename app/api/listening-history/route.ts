import { listeningRequest } from "@/lib/history-request";

export function GET(req: Request) { return listeningRequest(req); }
export function DELETE(req: Request) { return listeningRequest(req); }
