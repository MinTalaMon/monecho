import {operationalFailure} from "./log";
import { mediaKey } from "./episodes";
import { currentUser } from "./session";
import { getCover } from "./storage";
import { signAudio } from "./audio-storage";

export async function episodeMedia(id: string, audio: boolean, preview = false) {
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" };
  try {
    const user = !audio || preview ? await currentUser() : null;
    const owner = user?.publishing==="suspended" ? null : user?.role === "creator" || user?.role === "admin" ? user.id : null;
    const key = await mediaKey(id, owner, audio);
    if (!key) return new Response(null,{ status:404, headers });
    if (audio) return new Response(null,{ status:307, headers: { ...headers, Location: await signAudio(key) } });
    return new Response(Buffer.from(await getCover(key)),{ headers:{ ...headers, "Content-Type":"image/webp" } });
  } catch(error) { operationalFailure("playback",error); return new Response(null,{ status:503,headers }); }
}
