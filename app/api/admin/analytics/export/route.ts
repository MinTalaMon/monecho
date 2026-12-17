import {adminActor,failure,privateHeaders} from "@/lib/admin/access";
import {platform,platformCsv} from "@/lib/admin/analytics";
import {verifyAdmin} from "@/lib/admin/mutations";
import {transaction} from "@/lib/db";
import {budget} from "@/lib/search-limit";
import {InputError} from "@/lib/input-error";

const allow=budget(15);
export async function GET(request:Request){
  try{
    const actor=await adminActor();
    if(!allow()) throw new InputError("Try again in a minute.",429);
    const data=await platform(Object.fromEntries(new URL(request.url).searchParams));
    await transaction(async db=>{
      await verifyAdmin(db,actor,true);
      await db.query(`INSERT INTO audit_logs(actor_id,request_id,action,entity_type,entity_id,previous_values,new_values,reason)
        VALUES($1,gen_random_uuid(),'export','analytics',$2,'{}','{}','Aggregate platform export')`,[actor.id,data.dates.from+"/"+data.dates.to]);
    });
    return new Response(platformCsv(data),{headers:{...privateHeaders,"Content-Type":"text/csv; charset=utf-8",
      "Content-Disposition":'attachment; filename="platform.csv"'}});
  }catch(error){return failure(error);}
}
