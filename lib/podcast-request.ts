import {operationalFailure} from "./log";
import { currentUser } from "./session";
import { saveShow } from "./manage";
import { maxArtwork, podcastSchema, InputError } from "./validations/podcast";
import { z } from "zod";

const maxBody = maxArtwork + 64 * 1024;
export async function readForm(request: Request) {
  const type = request.headers.get("content-type") ?? "";
  if (!type.startsWith("multipart/form-data;") || !request.body) throw new InputError("Submit a podcast form.", 415);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBody) {
      await reader.cancel();
      throw new InputError("Artwork must be at most 5 MB.", 413);
    }
    chunks.push(value);
  }
  try {
    return await new Response(Buffer.concat(chunks), { headers: { "Content-Type": type } }).formData();
  } catch { throw new InputError("Invalid upload form."); }
}

export async function savePodcastRequest(request: Request, id?: string) {
  const json=(data:object,options:{status:number})=>Response.json(data,{...options,headers:{"Cache-Control":"private, no-store"}});
  try {
    const origin = new URL(process.env.BETTER_AUTH_URL ?? "").origin;
    if (request.headers.get("origin") !== origin) throw new InputError("Invalid request origin.", 403);
    const user = await currentUser();
    if (!user) throw new InputError("Log in to continue.", 401);
    if (user.publishing==="suspended" || !["creator", "admin"].includes(user.role)) throw new InputError("Creator access required.", 403);
    if (id !== undefined && !z.uuid().safeParse(id).success) throw new InputError("Podcast not found.", 404);
    const form = await readForm(request);
    const data = podcastSchema.safeParse({ ...Object.fromEntries(form), categories: form.getAll("categories") });
    if (!data.success) throw new InputError(data.error.issues[0].message);
    const art = form.get("artwork");
    if (art !== null && !(art instanceof File)) throw new InputError("Invalid artwork.");
    const saved = await saveShow(user.id, id, data.data, art && (art.size || art.name) ? art : undefined);
    return json({ id: saved }, { status: id ? 200 : 201 });
  } catch (error) {
    if (error instanceof InputError) return json({ error: error.message }, { status: error.status });
    operationalFailure("catalog",error);
    return json({ error: "We couldn’t save your podcast. Please try again." }, { status: 500 });
  }
}
