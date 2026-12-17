import {transaction} from "../db.ts";

// This is only called by the local operator CLI, never by an HTTP route.
export function bootstrap(email:string) {
  return transaction(async db=>{
    await db.query("SELECT pg_advisory_xact_lock(hashtext('monecho:administrators'))");
    if((await db.query(`SELECT 1 FROM "user" WHERE role='admin' LIMIT 1`)).rowCount) return false;
    const result=await db.query(`SELECT id,role FROM "user" WHERE email=$1 AND "emailVerified" AND NOT suspended FOR UPDATE`,[email]);
    if(!result.rowCount) return false;
    const {id,role}=result.rows[0];
    await db.query(`UPDATE "user" SET role='admin',"updatedAt"=now() WHERE id=$1`,[id]);
    await db.query('DELETE FROM "session" WHERE "userId"=$1',[id]);
    await db.query(`INSERT INTO audit_logs(actor_id,request_id,action,entity_type,entity_id,previous_values,new_values,reason)
      VALUES($1,gen_random_uuid(),'bootstrap','user',$1,jsonb_build_object('role',$2::text),'{"role":"admin"}','First administrator established by local operator')`,[id,role]);
    return true;
  });
}
