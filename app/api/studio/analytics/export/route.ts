import {operationalFailure} from "@/lib/log";
import { currentUser,requireUser } from "@/lib/session";
import { InputError } from "@/lib/input-error";
import { budget } from "@/lib/search-limit";
import { filters } from "@/lib/analytics/filters";
import { report } from "@/lib/analytics/report";
import { csv } from "@/lib/analytics/csv";

const allow=budget(60);
export async function GET(request:Request) {
  const headers={"Cache-Control":"private, no-store"};
  try {
    const user=await currentUser();
    if(!user) throw new InputError("Sign in required.",401);
    if(user.publishing==="suspended" || !["creator","admin"].includes(user.role)) throw new InputError("Creator access required.",403);
    await requireUser("creator");
    if(!allow()) throw new InputError("Try again in a minute.",429);
    const params=new URL(request.url).searchParams;
    if(params.size!==new Set(params.keys()).size) throw new InputError("Duplicate filters.");
    const data=await report(user.id,filters(Object.fromEntries(params)),true);
    return new Response(csv(data),{headers:{...headers,"Content-Type":"text/csv; charset=utf-8",
      "Content-Disposition":'attachment; filename="monecho-'+data.dates.from+'-'+data.dates.to+'.csv"',
      "X-Content-Type-Options":"nosniff"}});
  } catch(error) {
    if(!(error instanceof InputError)) operationalFailure("analytics",error);
    return Response.json({error:error instanceof InputError?error.message:"Export unavailable."},
      {status:error instanceof InputError?error.status:503,headers});
  }
}
