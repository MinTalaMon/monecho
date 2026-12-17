import {platformStatement} from "../../lib/admin/analytics";
import { randomUUID } from "node:crypto";
import { expect } from "vitest";
import type pg from "pg";
import { record } from "../../lib/analytics/events";
import { filters } from "../../lib/analytics/filters";
import { report,reportStatement } from "../../lib/analytics/report";
import { csv } from "../../lib/analytics/csv";
import { activity,activitySql } from "../../lib/discovery";

export async function checkAnalytics(db:pg.Client,owner:string,other:string,show:string,id:string) {
  const f=filters({episode:id});
  const session=randomUUID();
  const send=(user:string,sequence:number,position:number,elapsed:number)=>record({user},{episode:id,session,
    events:[{sequence,position,elapsed,rate:1,kind:sequence===1?"start":"progress"}]});
  await Promise.all([send(owner,1,0,0),send(owner,1,0,0)]);
  await expect(send(other,2,0,0)).rejects.toMatchObject({status:409});
  await expect(send(owner,3,0,0)).rejects.toMatchObject({status:409});
  await expect(send(owner,2,30000,30000)).rejects.toMatchObject({status:422});
  await db.query("UPDATE listening_sessions SET started_at=now()-interval '100 seconds' WHERE id=$1",[session]);
  await expect(send(owner,2,100001,100000)).rejects.toMatchObject({status:422});
  await Promise.all([send(owner,2,30000,30000),send(owner,2,30000,30000)]);
  await send(owner,3,95000,95000);
  expect((await db.query("SELECT count(*)::int n FROM listening_events WHERE session_id=$1",[session])).rows[0].n).toBe(3);
  const one=await report(owner,f);
  expect(one.current).toMatchObject({plays:1,listeners:1,completed:1,completion:100,average:95});
  expect(one.retention).toBeNull();
  await expect(report(other,f,true)).rejects.toMatchObject({status:404});
  await expect(report(other,filters({podcast:show}))).rejects.toMatchObject({status:404});
  await db.query(`INSERT INTO listening_sessions(id,episode_id,user_id,duration_ms,started_at,active_ms,elapsed_ms,qualified_at,segments)
    SELECT gen_random_uuid(),$1,$2,100000,now()-interval '1 minute',30000,30000,now(),7`,[id,other]);
  expect((await activity()).tracks[0].id).toBe(id);
  await db.query("UPDATE listening_sessions SET started_at=started_at-interval '8 days',qualified_at=qualified_at-interval '8 days' WHERE user_id=$1",[other]);
  expect((await activity()).tracks).toEqual([]);
  await db.query(`INSERT INTO listening_sessions(id,episode_id,user_id,guest_hash,duration_ms,started_at,active_ms,elapsed_ms,qualified_at,segments)
    SELECT gen_random_uuid(),$1,CASE WHEN i=1 THEN $2::text END,CASE WHEN i>1 THEN repeat(i::text,64) END,100000,
      now()-i*interval '1 day',30000,30000,now()-i*interval '1 day',7 FROM generate_series(1,4) i`,[id,owner]);
  await db.query(`INSERT INTO listening_sessions(id,episode_id,user_id,duration_ms,started_at,active_ms,elapsed_ms,qualified_at)
    VALUES(gen_random_uuid(),$1,$2,100000,now()-interval '35 days',40000,40000,now()-interval '35 days'),
    (gen_random_uuid(),$1,$2,100000,now(),5000,5000,NULL)`,[id,owner]);
  const result=await report(owner,f);
  expect(result.current).toMatchObject({plays:6,listeners:5,completed:1});
  expect(result.current.hours).toBeCloseTo(250/3600,7);
  expect(result.current.average).toBeCloseTo(245/6);
  expect(result.current.completion).toBeCloseTo(100/6);
  expect(result.previous.plays).toBe(1);
  expect(result.series.reduce((n,p)=>n+p.plays,0)).toBe(6);
  expect(result.retention?.[0]).toBe(100);
  expect(result.retention?.[9]).toBeCloseTo(100/6);
  expect(csv(result)).toContain("6,5,0.069444,40.833333,1,16.666667");
  expect(csv(result)).not.toContain(session);
  expect((await report(owner,filters({podcast:show,range:"7"}))).current.plays).toBe(5);
  if(process.env.MEASURE_ANALYTICS!=="1" && process.env.MEASURE_ADMIN!=="1") return;
  await db.query("BEGIN");
  try {
    await db.query(`INSERT INTO listening_sessions(id,episode_id,guest_hash,duration_ms,started_at,active_ms,elapsed_ms,qualified_at)
      SELECT gen_random_uuid(),e.id,lpad(to_hex(i%500),64,'0'),100000,now()-i*interval '10 minutes',
        30000,30000,now()-i*interval '10 minutes' FROM episodes e CROSS JOIN generate_series(1,5000)i WHERE e.podcast_id=$1`,[show]);
    await db.query("ANALYZE listening_sessions");
    for(const [name,q] of Object.entries({platform:platformStatement(result.dates),overview:reportStatement(owner,filters({}),result.dates),
      episode:reportStatement(owner,f,result.dates),trending:{text:activitySql,values:[null]}})) {
      const times=[];
      for(let i=0;i<4;i++){
        const plan=await db.query("EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) "+q.text,[...q.values]);
        if(i) times.push(plan.rows[0]["QUERY PLAN"][0]["Execution Time"]);
      }
      console.log(name,"warm ms",times);
    }
  } finally {await db.query("ROLLBACK");}
}
