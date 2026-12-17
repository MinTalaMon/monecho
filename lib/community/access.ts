import type { PoolClient } from "pg";
import { episodeSources, publicPodcast, publicEpisode } from "../episodes";
import { InputError } from "../input-error";

export function missing():never { throw new InputError("Item unavailable.",404); }

export async function visibleEpisode(db:PoolClient,id:string) {
  const {rows}=await db.query<{owner:string;podcast:string}>(`
    SELECT c.user_id AS owner,p.id AS podcast FROM ${episodeSources}
    WHERE e.id=$1 AND ${publicEpisode} FOR SHARE OF e,p`,[id]);
  return rows[0] ?? missing();
}

export async function visiblePodcast(db:PoolClient,id:string) {
  const {rows}=await db.query<{owner:string}>(`SELECT c.user_id AS owner FROM podcasts p JOIN creators c ON c.id=p.creator_id
    WHERE p.id=$1 AND ${publicPodcast} FOR SHARE OF p`,[id]);
  return rows[0] ?? missing();
}

export async function charge(db:PoolClient,user:string,family:string,max:number) {
  const result=await db.query(`INSERT INTO community_limits AS l(user_id,family) VALUES($1,$2)
    ON CONFLICT(user_id,family) DO UPDATE SET
      requests=CASE WHEN l.started<=now()-interval '1 minute' THEN 1 ELSE l.requests+1 END,
      started=CASE WHEN l.started<=now()-interval '1 minute' THEN now() ELSE l.started END
    WHERE l.requests<$3 OR l.started<=now()-interval '1 minute'`,[user,family,max]);
  if(!result.rowCount) throw new InputError("Too many requests. Try again in a minute.",429);
}
