import {checkCreator} from "./manage";
import type { PoolClient } from "pg";
import { z } from "zod";
import { getPool, transaction } from "./db";
import { claimUpload, cleanCovers, stageCover } from "./artwork";
import { checkAudio } from "./audio-storage";
import { InputError, transitions, type Action, type Status } from "./validations/podcast";

const number = z.union([z.literal("").transform(() => null), z.string().regex(/^[1-9]\d{0,7}$/, "Enter a positive number up to eight digits.").transform(Number)]).optional();
const fields = z.object({
  title: z.string().trim().min(1, "Enter an episode title.").max(150),
  description: z.string().trim().max(8000),
  episode: number, season: number,
});

type Locked = {
  status: Status; parent: Status; description: string; audio_status: string;
  audio_object_key: string | null; audio_file_size: number; artwork_object_key: string | null;
};

export async function lockEpisode(client: PoolClient, owner: string, id: string) {
  await checkCreator(client,owner);
  const result = await client.query<Locked>(`SELECT e.status,p.status AS parent,e.description,e.audio_status,
    e.audio_object_key,e.audio_file_size,e.artwork_object_key FROM episodes e
    JOIN podcasts p ON p.id=e.podcast_id JOIN creators c ON c.id=p.creator_id
    WHERE e.id=$1 AND c.user_id=$2 FOR UPDATE OF e FOR SHARE OF p`, [id, owner]);
  if (!result.rowCount) throw new InputError("Episode not found.", 404);
  return result.rows[0];
}

export async function saveEpisode(owner: string, id: string | undefined, form: FormData) {
  const parsed = fields.safeParse(Object.fromEntries(form));
  if (!parsed.success) throw new InputError(parsed.error.issues[0].message);
  const data = parsed.data;
  const parent = id ? null : form.get("podcast");
  if (!id && !z.uuid().safeParse(parent).success) throw new InputError("Choose a podcast.");
  const { rows } = await getPool().query(`SELECT p.id FROM podcasts p JOIN creators c ON c.id=p.creator_id
    WHERE c.user_id=$1 AND (p.id=$2 OR EXISTS(SELECT 1 FROM episodes WHERE id=$3 AND podcast_id=p.id))`, [owner, parent, id]);
  if (!rows.length) throw new InputError("Podcast or episode not found.", 404);
  const file = form.get("artwork");
  if (file !== null && !(file instanceof File)) throw new InputError("Invalid artwork.");
  const image = file && (file.name || file.size) ? file : null;
  if (image) await claimUpload(owner);
  const cover = image ? await stageCover(image) : null;
  const episodeId = id ?? crypto.randomUUID();
  try {
    await transaction(async client => {
      await checkCreator(client,owner);
      const episode = id ? await lockEpisode(client, owner, id) : null;
      const podcast = await client.query(`SELECT p.status FROM podcasts p JOIN creators c ON c.id=p.creator_id
        WHERE c.user_id=$1 AND p.id=$2 FOR SHARE OF p`, [owner, rows[0].id]);
      if (!podcast.rowCount) throw new InputError("Podcast not found.", 404);
      if (episode?.status === "archived" || podcast.rows[0].status === "archived")
        throw new InputError("Restore the archived item before editing.", 409);
      if(episode?.status==="published") await checkCreator(client,owner,true);
      if (episode?.status === "published" && !data.description) throw new InputError("A published episode needs a description.");
      if (cover) {
        const claimed = await client.query("DELETE FROM artwork_cleanup WHERE object_key=$1 AND retry_at>now()", [cover.key]);
        if (!claimed.rowCount) throw new InputError("Cover expired. Try again.");
        if (episode?.artwork_object_key) await client.query("INSERT INTO artwork_cleanup(object_key) VALUES ($1)", [episode.artwork_object_key]);
      }
      const values = [episodeId, data.title.normalize(), data.description.normalize(), data.episode, data.season, cover?.key];
      if (episode) {
        await client.query(`UPDATE episodes SET title=$2,description=$3,episode_number=$4,season_number=$5,
          artwork_object_key=coalesce($6,artwork_object_key),updated_at=now() WHERE id=$1`, values);
      } else {
        const prefix = data.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0,48).replace(/^-|-$/g,"") || "episode";
        await client.query(`INSERT INTO episodes(id,title,description,episode_number,season_number,artwork_object_key,podcast_id,slug)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, [...values, parent, prefix + "-" + episodeId]);
      }
    });
  } catch (error) {
    if (cover) await cleanCovers(cover.key);
    throw error;
  }
  if (cover) await cleanCovers();
  return episodeId;
}

export async function episodeStatus(owner: string, id: string, action: Action) {
  await transaction(async client => {
    const episode = await lockEpisode(client, owner, id);
    const transition = transitions[action];
    if (!transition.from.some(s => s === episode.status)) throw new InputError("Status changed. Refresh and try again.", 409);
    if (action === "publish") {
      await checkCreator(client,owner,true);
      if(!(await client.query("SELECT id FROM episodes WHERE id=$1 AND moderation='allowed' AND podcast_id IN (SELECT id FROM public_podcasts)",[id])).rowCount)
        throw new InputError("The podcast and episode must be eligible before publication.",422);
      if (episode.parent !== "published") throw new InputError("Publish the podcast first.", 422);
      if (!episode.description.trim() || episode.audio_status !== "ready" || !episode.audio_object_key)
        throw new InputError("Add a description and verified audio before publishing.", 422);
      await checkAudio(episode.audio_object_key, episode.audio_file_size);
    }
    if (action === "archive") {
      await client.query("UPDATE audio_uploads SET state='failed' WHERE episode_id=$1 AND state IN ('pending','uploaded','validating')", [id]);
    }
    await client.query(`UPDATE episodes SET status=$2,updated_at=now(),
      audio_status=CASE WHEN $2='archived' THEN CASE WHEN audio_object_key IS NULL THEN 'pending' ELSE 'ready' END ELSE audio_status END,
      published_at=CASE WHEN $2='published' THEN now() END, archived_at=CASE WHEN $2='archived' THEN now() END WHERE id=$1`, [id,transition.to]);
  });
}
