import {operationalFailure} from "./log";
import { z } from "zod";
import { InputError } from "./input-error";
import { currentUser } from "./session";
import { readForm } from "./podcast-request";
import { episodeStatus, saveEpisode } from "./episode-management";
import { beginUpload, finishUpload } from "./audio-uploads";

const actions = z.enum(["publish","unpublish","archive","restore"]);
export async function episodeRequest(request: Request, id?: string) {
  const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
  try {
    if (request.headers.get("origin") !== new URL(process.env.BETTER_AUTH_URL ?? "").origin)
      throw new InputError("Invalid request origin.", 403);
    const user = await currentUser();
    if (!user) throw new InputError("Sign in to continue.", 401);
    if (user.publishing==="suspended" || user.role !== "creator" && user.role !== "admin") throw new InputError("Creator access required.", 403);
    if (id !== undefined && !z.uuid().safeParse(id).success) throw new InputError("Episode not found.", 404);
    const form = await readForm(request);
    const action = form.get("action");
    if (!action || action === "save") return json({ id: await saveEpisode(user.id,id,form) }, id ? 200 : 201);
    if (!id) throw new InputError("Save a draft first.");
    if (action === "upload") return json(await beginUpload(user.id,id,form));
    if (action === "complete" || action === "cancel") {
      const upload = z.uuid().safeParse(form.get("upload"));
      if (!upload.success) throw new InputError("Invalid upload.");
      const result = await finishUpload(user.id,id,upload.data,action === "cancel");
      return json(result, "validating" in result ? 202 : 200);
    }
    const change = actions.safeParse(action);
    if (!change.success) throw new InputError("Unknown action.");
    await episodeStatus(user.id,id,change.data);
    return json({ id });
  } catch (error) {
    if (error instanceof InputError) return json({ error: error.message }, error.status);
    operationalFailure("upload",error);
    return json({ error: "Couldn’t complete this action. Refresh and try again." }, 500);
  }
}
