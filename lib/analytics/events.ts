import { z } from "zod";
import { transaction } from "../db";
import { episodeSources,publicEpisode } from "../episodes";
import { InputError } from "../input-error";
import { speeds } from "../listening";
import { advance,type State } from "./playback";

const sample=z.strictObject({
  sequence:z.int().min(1).max(50000),position:z.int().min(0).max(2147483647),
  elapsed:z.int().min(0).max(86400000),rate:z.number().refine(n=>speeds.includes(n)),
  kind:z.enum(["start","resume","progress","pause","buffer","seek","rate","end"]),
});
export const batchSchema=z.strictObject({
  session:z.uuid(),episode:z.uuid(),events:z.array(sample).min(1).max(24),
}).refine(({events})=>events.every((e,i)=>!i || e.sequence===events[i-1].sequence+1));

export type Identity={user:string;guest?:never}|{guest:string;user?:never};

export function record(identity:Identity,batch:z.infer<typeof batchSchema>) {
  return transaction(async db=>{
    const {session,episode,events}=batch;
    const target=await db.query(`SELECT e.duration_seconds*1000 AS duration FROM ${episodeSources}
      WHERE e.id=$1 AND ${publicEpisode} FOR SHARE OF e,p`,[episode]);
    if(!target.rowCount) throw new InputError("Episode unavailable.",404);
    const duration=target.rows[0].duration;
    const keys=[session,episode,identity.user,identity.guest,duration];
    if(events[0].sequence===1 && events[0].kind==="start")
      await db.query(`INSERT INTO listening_sessions(id,episode_id,user_id,guest_hash,duration_ms)
        VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,keys);
    const result=await db.query<State & {age:number}>(`SELECT sequence,position_ms AS position,elapsed_ms AS elapsed,
      running,rate,active_ms AS active,duration_ms AS duration,coverage,segments,qualified_at IS NOT NULL AS qualified,
      completed_at IS NOT NULL AS completed,ended_at IS NOT NULL AS ended,
      extract(epoch FROM clock_timestamp()-started_at)::float8*1000 AS age FROM listening_sessions
      WHERE id=$1 AND episode_id=$2 AND user_id IS NOT DISTINCT FROM $3 AND guest_hash IS NOT DISTINCT FROM $4
        AND duration_ms=$5 AND started_at>now()-interval '24 hours' FOR UPDATE`,keys);
    const state=result.rows[0];
    if(!state) throw new InputError("Playback session unavailable.",409);
    const fresh=events.filter(e=>e.sequence>state.sequence);
    if(!fresh.length) return;
    const rows=fresh.map(e=>{
      const before=state.completed;
      const active=advance(state,e,state.age);
      return {...e,active,completed:state.completed && !before};
    });
    await db.query(`INSERT INTO listening_events(session_id,sequence,kind,position_ms,elapsed_ms,rate,active_ms,reached_completion)
      SELECT $1,sequence,kind,position,elapsed,rate,active,completed FROM jsonb_to_recordset($2)
        AS v(sequence int,kind text,position int,elapsed int,rate real,active int,completed boolean)`,[session,JSON.stringify(rows)]);
    await db.query(`UPDATE listening_sessions SET sequence=$2,position_ms=$3,elapsed_ms=$4,running=$5,
      rate=$6,active_ms=$7,coverage=$8,segments=$9,last_activity_at=statement_timestamp(),
      qualified_at=coalesce(qualified_at,CASE WHEN $10 THEN statement_timestamp() END),
      completed_at=coalesce(completed_at,CASE WHEN $11 THEN statement_timestamp() END),
      ended_at=CASE WHEN $12 THEN statement_timestamp() END WHERE id=$1`,
      [session,state.sequence,state.position,state.elapsed,state.running,state.rate,state.active,
        JSON.stringify(state.ended?[]:state.coverage),state.segments,state.qualified,state.completed,state.ended]);
  });
}
