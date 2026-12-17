import {z} from "zod";
import {adminActor,failure,privateHeaders} from "@/lib/admin/access";
import {verifyAdmin} from "@/lib/admin/mutations";
import {transaction} from "@/lib/db";
import {getCover} from "@/lib/storage";
import {signAudio} from "@/lib/audio-storage";
import {InputError} from "@/lib/input-error";
import {budget} from "@/lib/search-limit";

const allow=budget(180);
export async function GET(_:Request,context:RouteContext<"/api/admin/media/[kind]/[id]">) {
  try {
    const actor=await adminActor();
    const {kind,id}=await context.params;
    if(!allow()) throw new InputError("Slow down.",429);
    if(!z.uuid().safeParse(id).success || !["audio","episode","podcast"].includes(kind)) throw new InputError("Unavailable.",404);
    const key=await transaction(async db=>{
      await verifyAdmin(db,actor,kind==="audio");
      const result=await db.query(kind==="podcast"?"SELECT cover_image_key AS key FROM podcasts WHERE id=$1":
        kind==="audio"?"SELECT audio_object_key AS key FROM episodes WHERE id=$1 AND audio_status='ready'":
        "SELECT coalesce(e.artwork_object_key,p.cover_image_key) AS key FROM episodes e JOIN podcasts p ON e.podcast_id=p.id WHERE e.id=$1",[id]);
      const key=result.rows[0]?.key;
      if(!key || (kind==="audio" && !/^audio\/[a-f0-9-]{36}\.mp3$/.test(key))) throw new InputError("Unavailable.",404);
      if(kind==="audio") await db.query(`INSERT INTO audit_logs(actor_id,request_id,action,entity_type,entity_id,previous_values,new_values,reason)
        VALUES($1,gen_random_uuid(),'preview','episode',$2,'{}','{}','Moderator audio access')`,[actor.id,id]);
      return key;
    });
    if(kind==="audio") return new Response(null,{status:307,headers:{...privateHeaders,Location:await signAudio(key)}});
    return new Response(Buffer.from(await getCover(key)),{headers:{...privateHeaders,"Content-Type":"image/webp"}});
  } catch(error) {return failure(error);}
}
