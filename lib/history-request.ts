import { z } from "zod";
import { currentUser } from "./session";
import { InputError } from "./input-error";
import { changeHistory, historyPage, listenerScope, lookupTracks } from "./history";

const eventSchema = z.strictObject({
  position:z.number().nonnegative(), ended:z.boolean().default(false), at:z.number().int().positive()
});

export async function jsonBody(req: Request, maximum=8192) {
  if (!req.headers.get("content-type")?.startsWith("application/json")) throw new InputError("Expected JSON.",415);
  const reader = req.body?.getReader();
  if (!reader) throw new InputError("Missing request.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const {value,done} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size>maximum) { await reader.cancel(); throw new InputError("Request too large.",413); }
    chunks.push(value);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString()); }
  catch { throw new InputError("Invalid JSON."); }
}

export async function listeningRequest(req: Request, id?: string) {
  const json = (data:object,status=200) => Response.json({ ...data, now:Date.now() },
    {status,headers:{"Cache-Control":"private, no-store"}});
  try {
    if (req.method!=="GET" && req.headers.get("origin")!==new URL(process.env.BETTER_AUTH_URL ?? "").origin)
      throw new InputError("Invalid origin.",403);
    const user = await currentUser();
    const scope = req.headers.get("x-listener");
    if (scope && scope !== (user ? listenerScope(user.id) : "guest")) throw new InputError("Account changed. Reload this page.",409);
    if (req.method==="POST") {
      const ids = z.array(z.uuid()).max(100).safeParse(await jsonBody(req));
      if (!ids.success) throw new InputError("Invalid episode list.");
      return json({items:await lookupTracks(user?.id ?? null,ids.data)});
    }
    if (!user) throw new InputError("Sign in to view listening history.",401);
    if (id !== undefined && !z.uuid().safeParse(id).success) throw new InputError("Episode unavailable.",404);
    if (req.method==="GET") {
      const params = new URL(req.url).searchParams;
      const page = z.coerce.number().int().min(1).max(100000).safeParse(params.get("page") ?? 1);
      if (!page.success) throw new InputError("Invalid page.");
      const items = await historyPage(user.id,page.data,params.get("unfinished")==="1");
      return json({items:items.slice(0,10),more:items.length>10});
    }
    if (req.method==="DELETE") return json(await changeHistory(user.id,id));
    const value = eventSchema.safeParse(await jsonBody(req));
    if (!id || !value.success || value.data.at > Date.now()+30000 || value.data.at < Date.now()-86400000)
      throw new InputError("Invalid listening progress.");
    return json(await changeHistory(user.id,id,value.data));
  } catch (error) {
    return error instanceof InputError ? json({error:error.message},error.status) : json({error:"Listening history is unavailable."},503);
  }
}
