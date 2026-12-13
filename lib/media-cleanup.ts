import { getPool, transaction } from "./db.ts";
import { removeObject } from "./storage.ts";

// Terminal attempts cannot be attached again. Never touch a key still referenced by an episode.
export async function cleanAudio(previous?: string) {
  const pool = getPool();
  const expired = previous ? { rows: [] } : await pool.query(`SELECT episode_id FROM audio_uploads WHERE state IN ('pending','uploaded','validating')
    AND expires_at < now() - interval '5 minutes' LIMIT 100`);
  for (const { episode_id } of expired.rows) {
    await transaction(async client => {
      await client.query("SELECT id FROM episodes WHERE id=$1 FOR UPDATE", [episode_id]);
      const stale = await client.query(`UPDATE audio_uploads SET state='failed' WHERE episode_id=$1
        AND state IN ('pending','uploaded','validating') AND expires_at < now() - interval '5 minutes'`, [episode_id]);
      if (stale.rowCount) await client.query(`UPDATE episodes SET audio_status=CASE WHEN audio_object_key IS NULL THEN 'failed' ELSE 'ready' END,
        updated_at=now() WHERE id=$1`, [episode_id]);
    });
  }
  for (const stage of [true,false]) {
    if (previous && stage) continue;
    const column = stage ? "staging_key" : "delivery_key";
    const flag = stage ? "staged_removed" : "delivery_removed";
    const due = stage ? "expires_at < now() - interval '1 hour'" :
      "(state='ready' OR expires_at < now() - interval '5 minutes')";
    const result = await pool.query(`SELECT id, ${column} AS key FROM audio_uploads u
      WHERE state IN ('failed','ready') AND NOT ${flag} AND ${due}
      AND ($1::text IS NULL OR u.delivery_key=$1)
      AND NOT EXISTS (SELECT 1 FROM episodes e WHERE e.audio_object_key=u.${column})
      ORDER BY expires_at LIMIT 100`, [previous]);
    for (const row of result.rows) {
      await removeObject(row.key);
      await pool.query(`UPDATE audio_uploads SET ${flag}=true WHERE id=$1`, [row.id]);
    }
  }
}
