import {operationalFailure} from "@/lib/log";
import { createHmac } from "node:crypto";
import { z } from "zod";
import { batchSchema,record,type Identity } from "@/lib/analytics/events";
import { currentUser } from "@/lib/session";
import { listenerScope } from "@/lib/history";
import { jsonBody } from "@/lib/json-body";
import { InputError } from "@/lib/input-error";
import { budget } from "@/lib/search-limit";

const capacity=budget(6000);
const counts=new Map<string,number>();
let reset=0;
function limit(key:string) {
  if(Date.now()>=reset) { counts.clear();reset=Date.now()+60000; }
  const count=(counts.get(key) ?? 0)+1;
  if(count>120) throw new InputError("Slow down.",429);
  counts.set(key,count);
}

export async function POST(request:Request) {
  const headers={"Cache-Control":"private, no-store"};
  try {
    if(request.headers.get("origin")!==new URL(process.env.BETTER_AUTH_URL ?? "").origin)
      throw new InputError("Invalid origin.",403);
    if(!capacity()) throw new InputError("Slow down.",429);
    const user=await currentUser();
    const scope=request.headers.get("x-listener");
    if(scope!==(user?listenerScope(user.id):"guest")) throw new InputError("Account changed.",409);
    let identity:Identity;
    if(user) identity={user:user.id};
    else {
      const consent=z.uuid().safeParse(request.headers.get("x-guest-consent"));
      if(!consent.success || process.env.NEXT_PUBLIC_GUEST_ANALYTICS==="off" ||
        request.headers.get("sec-gpc")==="1" || request.headers.get("dnt")==="1")
        throw new InputError("Guest reporting disabled.",403);
      identity={guest:createHmac("sha256",process.env.BETTER_AUTH_SECRET!).update("analytics:"+consent.data).digest("hex")};
    }
    limit(identity.user ?? identity.guest);
    const parsed=batchSchema.safeParse(await jsonBody(request));
    if(!parsed.success) throw new InputError("Invalid event batch.");
    await record(identity,parsed.data);
    return new Response(null,{status:204,headers});
  } catch(error) {
    if(!(error instanceof InputError))operationalFailure("analytics",error);
    return Response.json({error:error instanceof InputError?error.message:"Reporting unavailable."},
      {status:error instanceof InputError?error.status:503,headers});
  }
}
