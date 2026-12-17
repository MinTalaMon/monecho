import {operationalFailure} from "./log.ts";
import sharp from "sharp";
import { getPool } from "./db.ts";
import { artworkTypes, InputError, maxArtwork } from "./validations/podcast.ts";
import { artworkConfigured, putCover, removeObject } from "./storage.ts";

export async function decodeCover(file: File) {
  if (!file.size || file.size > maxArtwork) throw new InputError("Choose a nonempty cover up to 5 MB.", 413);
  if (!artworkTypes.includes(file.type)) throw new InputError("Choose a JPEG, PNG or WebP image.", 415);
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 4096 ** 2, failOn: "warning" });
    const { format, width, height, pages } = await image.metadata();
    if (`image/${format}` !== file.type || (pages ?? 1) !== 1 || width !== height || width < 300 || width > 4096) {
      throw new Error("Invalid artwork.");
    }
    // Decode every pixel and discard source metadata before storing a single static image.
    const bytes = await image.rotate().resize({ width: 1400, withoutEnlargement: true }).webp({ quality: 88 }).toBuffer();
    if (bytes.length > maxArtwork) throw new Error("Artwork too large.");
    return bytes;
  } catch {
    throw new InputError("Use a valid, static square JPEG, PNG or WebP between 300 and 4096 pixels.");
  }
}

export async function claimUpload(userId: string) {
  const result = await getPool().query(`
    UPDATE creators SET upload_window = date_trunc('minute', now()),
      upload_count = CASE WHEN upload_window = date_trunc('minute', now()) THEN upload_count + 1 ELSE 1 END
    WHERE user_id = $1 AND (upload_window IS DISTINCT FROM date_trunc('minute', now()) OR upload_count < 10)`, [userId]);
  if (!result.rowCount) throw new InputError("Upload limit reached. Try again in a minute.", 429);
}

export async function stageCover(file: File) {
  const bytes = await decodeCover(file);
  if (!artworkConfigured()) throw new InputError("Cover storage is unavailable. You can save a draft without artwork.", 503);
  const key = `covers/${crypto.randomUUID()}.webp`;
  await getPool().query("INSERT INTO artwork_cleanup (object_key, retry_at) VALUES ($1, now() + interval '1 hour')", [key]);
  try {
    await putCover(key, bytes);
    return { key, size: bytes.length };
  } catch (error) {
    await cleanCovers(key);
    throw error;
  }
}

// Only unclaimed keys are eligible. A failed delete stays recorded for the next upload.
export async function cleanCovers(failedKey?: string) {
  try {
    const pool = getPool();
    const { rows } = await pool.query<{ object_key: string }>(`
      UPDATE artwork_cleanup SET retry_at = '-infinity' WHERE object_key IN (
      SELECT object_key FROM artwork_cleanup a WHERE (retry_at <= now() OR object_key = $1)
        AND NOT EXISTS (SELECT 1 FROM podcasts WHERE cover_image_key = a.object_key)
        AND NOT EXISTS (SELECT 1 FROM episodes WHERE artwork_object_key = a.object_key)
      ORDER BY (object_key = $1) DESC, retry_at LIMIT 4 FOR UPDATE SKIP LOCKED)
      RETURNING object_key`, [failedKey ?? null]);
    await Promise.all(rows.map(async ({ object_key }) => {
      await removeObject(object_key);
      await pool.query("DELETE FROM artwork_cleanup WHERE object_key = $1", [object_key]);
    }));
  } catch { operationalFailure("cleanup"); }
}
