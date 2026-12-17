import {revalidatePath} from "next/cache";
import {adminActor,privateHeaders,failure} from "@/lib/admin/access";
import {command} from "@/lib/admin/schema";
import {administer} from "@/lib/admin/mutations";
import {jsonBody} from "@/lib/json-body";
import {InputError} from "@/lib/input-error";
import {budget} from "@/lib/search-limit";

const allow=budget(120);
export async function POST(request:Request) {
  try {
    if(request.headers.get("origin")!==new URL(process.env.BETTER_AUTH_URL??"").origin)
      throw new InputError("Invalid origin.",403);
    const actor=await adminActor();
    if(!allow()) throw new InputError("Try again in a minute.",429);
    const parsed=command.safeParse(await jsonBody(request,16384));
    if(!parsed.success) throw new InputError("Check the fields and confirmation. Use a short reason without links or credentials.");
    const result=await administer(actor,parsed.data);
    revalidatePath("/","layout");
    return Response.json(result,{headers:privateHeaders});
  } catch(error) { return failure(error); }
}
