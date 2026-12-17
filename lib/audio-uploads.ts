import {operationalFailure} from "./log";
import { z } from "zod";
import { transaction } from "./db";
import { lockEpisode } from "./episode-management";
import { checkAudio, signAudio, uploadTTL, validateUpload } from "./audio-storage";
import { maxAudioBytes, maxAudioMB } from "./audio-probe";
import { InputError } from "./input-error";
import { cleanAudio } from "./media-cleanup";

export async function beginUpload(owner: string, id: string, form: FormData) {
  const size = Number(form.get("size"));
  if (!maxAudioBytes) throw new InputError("Invalid audio limit on the server.", 503);
  if (!Number.isSafeInteger(size) || size < 1 || size > maxAudioBytes)
    throw new InputError(`Choose a nonempty MP3 up to ${maxAudioMB} MB.`, 413);
  if (form.get("type") !== "audio/mpeg" || !z.string().max(255).regex(/\.mp3$/i).safeParse(form.get("name")).success)
    throw new InputError("Choose an MP3 audio file.", 415);

  return transaction(async client => {
    // Serialize the per-creator quota before taking shared creator and episode locks.
    await client.query("SELECT id FROM creators WHERE user_id=$1 FOR UPDATE", [owner]);
    const episode = await lockEpisode(client, owner, id);
    if (episode.status !== "draft" || episode.parent === "archived") throw new InputError("Audio changes require a draft and an active podcast.", 409);
    const limit = await client.query(`SELECT count(*)::int AS total FROM audio_uploads u JOIN episodes e ON e.id=u.episode_id
      JOIN podcasts p ON p.id=e.podcast_id JOIN creators c ON c.id=p.creator_id
      WHERE c.user_id=$1 AND u.created_at > now()-interval '1 minute'`, [owner]);
    if (limit.rows[0].total >= 10) throw new InputError("Upload limit reached. Wait a minute.", 429);
    await client.query(`UPDATE audio_uploads SET state='failed' WHERE episode_id=$1 AND
      (state='pending' OR (state IN ('uploaded','validating') AND expires_at < now()-interval '5 minutes'))`, [id]);
    const active = await client.query("SELECT 1 FROM audio_uploads WHERE episode_id=$1 AND state IN ('uploaded','validating')", [id]);
    if (active.rowCount) throw new InputError("Audio is already being validated.", 409);
    const staging = "incoming/" + crypto.randomUUID() + ".mp3";
    const delivery = "audio/" + crypto.randomUUID() + ".mp3";
    const { rows } = await client.query(`INSERT INTO audio_uploads (episode_id,staging_key,delivery_key,expected_size,expires_at)
      VALUES ($1,$2,$3,$4,now()+$5 * interval '1 second') RETURNING id`, [id, staging, delivery, size, uploadTTL]);
    await client.query("UPDATE episodes SET audio_status='pending',updated_at=now() WHERE id=$1", [id]);
    return { upload: rows[0].id, url: await signAudio(staging, size) };
  });
}

async function failAttempt(owner: string, id: string, upload: string, cancel = false) {
  await transaction(async client => {
    await lockEpisode(client, owner, id);
    const failed = await client.query(`UPDATE audio_uploads SET state='failed'
      WHERE episode_id=$1 AND id=$2 AND (state='pending' OR ($3 AND state IN ('uploaded','validating')))`, [id,upload,!cancel]);
    if (failed.rowCount) await client.query(`UPDATE episodes SET audio_status=CASE WHEN audio_object_key IS NULL THEN 'failed' ELSE 'ready' END,
      updated_at=now() WHERE id=$1`, [id]);
  });
}

export async function finishUpload(owner: string, id: string, upload: string, cancel: boolean) {
  if (cancel) {
    await failAttempt(owner, id, upload, true);
    return { cancelled: true };
  }
  const attempt = await transaction(async client => {
    const episode = await lockEpisode(client, owner, id);
    const { rows } = await client.query(`SELECT *, expires_at <= now() AS expired FROM audio_uploads
      WHERE episode_id=$1 AND id=$2 FOR UPDATE`, [id, upload]);
    const row = rows[0];
    if (!row) throw new InputError("Upload not found.", 404);
    if (row.state === "ready") return { done: true } as const;
    if (row.state === "failed") throw new InputError("This upload is no longer active. Select the file again.", 410);
    if (row.state !== "pending") return { busy: true } as const;
    if (episode.status !== "draft" || episode.parent === "archived") throw new InputError("Episode is unavailable.", 409);
    await client.query("UPDATE audio_uploads SET state='uploaded' WHERE id=$1", [upload]);
    await client.query("UPDATE episodes SET audio_status='uploaded' WHERE id=$1", [id]);
    return { row, previous:episode.audio_object_key } as const;
  });
  if (attempt.done) return { ready: true };
  if (attempt.busy) return { validating: true };
  const row = attempt.row;
  try {
    if (row.expired) throw new InputError("Upload expired. Select the file again.", 410);
    const etag = await checkAudio(row.staging_key, row.expected_size);
    await transaction(async client => {
      await lockEpisode(client, owner, id);
      const active = await client.query("UPDATE audio_uploads SET state='validating' WHERE id=$1 AND state='uploaded'", [upload]);
      if (!active.rowCount) throw new InputError("Upload no longer active.", 409);
      await client.query("UPDATE episodes SET audio_status='validating' WHERE id=$1", [id]);
    });
    const audio = await validateUpload(row.staging_key, row.delivery_key, row.expected_size, etag);
    await transaction(async client => {
      const episode = await lockEpisode(client, owner, id);
      const ready = await client.query("UPDATE audio_uploads SET state='ready' WHERE id=$1 AND state='validating'", [upload]);
      if (!ready.rowCount || episode.status !== "draft" || episode.parent === "archived")
        throw new InputError("This upload is no longer active.", 409);
      await client.query(`UPDATE episodes SET audio_object_key=$2,audio_file_size=$3,duration_seconds=$4,
        bitrate_kbps=$5,sample_rate=$6,channels=$7,audio_mime_type='audio/mpeg',audio_status='ready',updated_at=now()
        WHERE id=$1`, [id,row.delivery_key,row.expected_size,audio.seconds,audio.bitrate,audio.sampleRate,audio.channels]);
    });
  } catch (error) {
    await failAttempt(owner, id, upload);
    throw error;
  }
  if (attempt.previous) {
    try { await cleanAudio(attempt.previous); } catch { operationalFailure("cleanup"); }
  }
  return { ready: true };
}
