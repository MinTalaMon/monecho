import nextEnv from "@next/env";
import { transaction,getPool } from "../lib/db.ts";

nextEnv.loadEnvConfig(process.cwd(),process.env.NODE_ENV!=="production");
const apply=process.argv.includes("--apply");
const tasks=[
  ["events","listening_events","received_at < now()-interval '30 days'"],
  ["intervals","listening_sessions","last_activity_at < now()-interval '1 day' AND coverage<>'[]'::jsonb"],
  ["sessions","listening_sessions","last_activity_at < now()-interval '24 months'"],
  ["follow changes","podcast_follow_events","created_at < now()-interval '24 months'"],
] as const;

try {
  await transaction(async db=>{
    for(const [name,table,where] of tasks) {
      const batch=`SELECT ctid FROM ${table} WHERE ${where} LIMIT 5000`;
      if(!apply) {
        const result=await db.query("SELECT count(*) FROM ("+batch+") candidates");
        console.log(name,"eligible in next batch",result.rows[0].count);
        continue;
      }
      const statement=name==="intervals"?"UPDATE listening_sessions SET coverage='[]'":"DELETE FROM "+table;
      const result=await db.query(statement+" WHERE ctid IN ("+batch+" FOR UPDATE SKIP LOCKED)");
      console.log(name,"processed",result.rowCount);
    }
  });
} catch {
  console.error("Analytics maintenance failed. Check migration and database access.");
  process.exitCode=1;
} finally {
  await getPool().end();
}
