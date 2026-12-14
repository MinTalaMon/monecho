import { createHash } from "node:crypto";
import { getPool, transaction } from "./db";
import { InputError } from "./input-error";
import { progressAt, type Entry } from "./listening";
import { publicEpisode, trackFields, episodeSources } from "./episodes";

// A namespace for queue IDs and a guard against stale tabs. It grants no permissions.
export function listenerScope(id: string) {
  return createHash("sha256").update("monecho:queue:" + id).digest("hex").slice(0,24);
}

const resume = `CASE WHEN h.duration_seconds=e.duration_seconds THEN json_build_object(
  'position',h.position_seconds,'completed',h.is_completed,'at',floor(extract(epoch FROM h.last_listened_at)*1000)) END AS progress`;

export async function lookupTracks(user: string | null, ids: string[]) {
  return (await getPool().query<Entry>(`SELECT ${trackFields},${resume} FROM ${episodeSources}
    LEFT JOIN listening_history h ON h.episode_id=e.id AND h.user_id=$1
    WHERE ${publicEpisode} AND e.id=ANY($2::text[])`, [user,ids])).rows;
}

export async function historyPage(user: string, page: number, unfinished: boolean) {
  return (await getPool().query<Entry>(`SELECT ${trackFields},${resume} FROM ${episodeSources}
    JOIN listening_history h ON h.episode_id=e.id AND h.user_id=$1
    WHERE ${publicEpisode} AND h.duration_seconds=e.duration_seconds
      AND (NOT $2 OR (NOT h.is_completed AND h.position_seconds>0))
    ORDER BY h.last_listened_at DESC, e.id LIMIT 11 OFFSET $3`, [user,unfinished,(page-1)*10])).rows;
}

export type ListeningEvent = { position: number; at: number; ended: boolean };

export async function changeHistory(user: string, id?: string, event?: ListeningEvent) {
  return transaction(async client => {
    // Serialize clears and writes on the same user, including concurrent pagehide requests.
    const state = await client.query(`INSERT INTO listening_state AS s(user_id) VALUES ($1)
      ON CONFLICT(user_id) DO UPDATE SET
        requests=CASE WHEN s.request_window<=now()-interval '1 minute' THEN 1 ELSE s.requests+1 END,
        request_window=CASE WHEN s.request_window<=now()-interval '1 minute' THEN now() ELSE s.request_window END
      WHERE s.requests<120 OR s.request_window<=now()-interval '1 minute'
      RETURNING removed_through < to_timestamp($2::double precision/1000) AS fresh`, [user,event?.at ?? 0]);
    if (!state.rowCount) throw new InputError("Too many changes. Try again in a minute.",429);
    if (!event) {
      await client.query(`UPDATE listening_state SET removed_through=greatest(removed_through,clock_timestamp(),
        (SELECT max(last_listened_at) FROM listening_history WHERE user_id=$1 AND ($2::text IS NULL OR episode_id=$2)))
        WHERE user_id=$1`,[user,id]);
      await client.query("DELETE FROM listening_history WHERE user_id=$1 AND ($2::text IS NULL OR episode_id=$2)",[user,id]);
      return { removed:true };
    }
    if (!state.rows[0].fresh) return { saved:false };
    const { rows } = await client.query<{duration_seconds:number}>(`SELECT e.duration_seconds FROM ${episodeSources}
      WHERE e.id=$1 AND ${publicEpisode} FOR SHARE OF e,p`, [id]);
    if (!rows.length) throw new InputError("Episode unavailable.",404);
    const duration = rows[0].duration_seconds;
    if (!Number.isFinite(event.position) || event.position < 0 || event.position > duration) throw new InputError("Invalid playback position.",422);
    const progress = progressAt(event.position,duration,event.ended,event.at);
    const saved = await client.query(`INSERT INTO listening_history AS h
      (user_id,episode_id,position_seconds,duration_seconds,is_completed,last_listened_at)
      VALUES ($1,$2,$3,$4,$5,to_timestamp($6::double precision/1000))
      ON CONFLICT(user_id,episode_id) DO UPDATE SET position_seconds=excluded.position_seconds,
        duration_seconds=excluded.duration_seconds, is_completed=excluded.is_completed,
        last_listened_at=excluded.last_listened_at, updated_at=clock_timestamp()
      WHERE h.last_listened_at < excluded.last_listened_at`,
      [user,id,progress.position,duration,progress.completed,progress.at]);
    return { saved:!!saved.rowCount };
  });
}
