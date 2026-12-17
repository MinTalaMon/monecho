import {operationalFailure} from "../log";
import {currentUser,requireUser,verifiedSession} from "../session";
import {InputError} from "../input-error";
import type {Actor} from "./schema";

export async function adminActor():Promise<Actor> {
  const user=await currentUser();
  if(!user) throw new InputError("Sign in required.",401);
  if(user.role!=="admin") throw new InputError("Administrator access required.",403);
  await requireUser("admin");
  const session=await verifiedSession();
  if(!session) throw new InputError("Sign in required.",401);
  return {id:user.id,sessionId:session.sessionId};
}
export const privateHeaders={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"};
export function failure(error:unknown) {
  const duplicate=error instanceof Error && "code" in error && error.code==="23505";
  if(!duplicate && !(error instanceof InputError)) operationalFailure("admin",error);
  const issue=error instanceof InputError?error:duplicate?new InputError("That name or slug is already used.",409):
    new InputError("Administration is temporarily unavailable.",503);
  return Response.json({error:issue.message},{status:issue.status,headers:privateHeaders});
}
