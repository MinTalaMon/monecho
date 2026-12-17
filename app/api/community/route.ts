import {operationalFailure} from "@/lib/log";
import {z} from "zod";
import {currentUser,requireUser} from "@/lib/session";
import {jsonBody} from "@/lib/json-body";
import {listenerScope} from "@/lib/history";
import {InputError} from "@/lib/input-error";
import {commandSchema} from "@/lib/community/schema";
import {engagement,mutate} from "@/lib/community/service";
import {lists} from "@/lib/community/playlists";
import {notifications} from "@/lib/community/notifications";

const pageNumber=z.coerce.number().int().min(1).max(10000);
const batch=z.array(z.uuid()).max(100);
function json(data:object,status=200) {
  return Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
}

async function handle(request:Request) {
  try {
    if(request.method==="POST" && request.headers.get("origin")!==new URL(process.env.BETTER_AUTH_URL ?? "").origin)
      throw new InputError("Invalid origin.",403);
    const user=await currentUser();
    const scope=request.headers.get("x-listener");
    if(scope && scope!==(user?listenerScope(user.id):"guest")) throw new InputError("Account changed. Reload this page.",409);
    const params=new URL(request.url).searchParams;
    if(request.method==="GET" && params.get("view")==="status") {
      const shows=batch.safeParse(params.getAll("show"));
      const episodes=batch.safeParse(params.getAll("episode"));
      if(!shows.success || !episodes.success) throw new InputError("Invalid items.");
      return json(await engagement(user?.id ?? null,shows.data,episodes.data));
    }
    if(!user) throw new InputError("Log in to continue.",401);
    if(request.method==="POST") {
      const parsed=commandSchema.safeParse(await jsonBody(request,16384));
      if(!parsed.success) throw new InputError("Check the fields and try again.",400);
      const result=await mutate(await requireUser(),parsed.data);
      return json({ok:true,...result});
    }
    const page=pageNumber.safeParse(params.get("page") ?? 1);
    if(!page.success) throw new InputError("Invalid page.");
    switch(params.get("view")) {
      case "lists": {
        const items=await lists(user.id,page.data);
        return json({items:items.slice(0,10).map(({title,id})=>({title,id})),more:items.length>10});
      }
      case "unread": return json(await notifications(user.id));
      case "inbox": return json(await notifications(user.id,page.data));
      default: throw new InputError("Unknown view.");
    }
  } catch(error) {
    if(!(error instanceof InputError))operationalFailure("community",error);
    return error instanceof InputError ? json({error:error.message},error.status) :
      json({error:"Community features are temporarily unavailable. Please retry."},503);
  }
}
export {handle as GET,handle as POST};
