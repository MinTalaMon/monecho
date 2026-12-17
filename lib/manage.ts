import type { PoolClient } from "pg";
import type { z } from "zod";
import { getPool, transaction } from "./db";
import { claimUpload, stageCover, cleanCovers } from "./artwork";
import { transitions, InputError, type Action, type Status, type creatorSchema, type podcastSchema } from "./validations/podcast";

export async function checkCreator(client:PoolClient,user:string,publishing=false) {
  const policy=await client.query(`SELECT c.publishing FROM creators c JOIN "user" u ON c.user_id=u.id
    WHERE c.user_id=$1 AND NOT u.suspended AND u.role IN ('creator','admin') FOR SHARE OF c,u`,[user]);
  if(!policy.rowCount || policy.rows[0].publishing==="suspended" || publishing && policy.rows[0].publishing!=="active")
    throw new InputError("Creator privileges are restricted.",403);
}

export async function saveCreator(userId: string, data: z.infer<typeof creatorSchema>, create: boolean) {
  const values = [userId, data.displayName, data.slug, data.biography, data.avatarUrl || null];
  await transaction(async client => {
    if (create) {
      if(!(await client.query('SELECT singleton FROM platform_settings WHERE creator_onboarding FOR SHARE')).rowCount)
        throw new InputError("Creator applications are temporarily closed.",403);
      if(!(await client.query('SELECT id FROM "user" WHERE id=$1 AND NOT suspended FOR UPDATE',[userId])).rowCount)
        throw new InputError("Account unavailable.",403);
      await client.query(`INSERT INTO creators (user_id, display_name, slug, biography, avatar_url)
        VALUES ($1, $2, $3, $4, $5)`, values);
      await client.query(`UPDATE "user" SET role = 'creator', "updatedAt" = now() WHERE id = $1 AND role = 'user'`, [userId]);
    } else {
      await checkCreator(client,userId,true);
      const result = await client.query(`UPDATE creators SET display_name=$2, slug=$3, biography=$4,
        avatar_url=$5, updated_at=now() WHERE user_id=$1`, values);
      if (!result.rowCount) throw new InputError("Create your creator profile first.");
    }
  });
}

async function lockShow(client: PoolClient, userId: string, id: string) {
  const result = await client.query<{ status: Status; description: string; cover_image_key: string | null }>(
    `SELECT p.status, p.description, p.cover_image_key FROM podcasts p JOIN creators c ON c.id=p.creator_id
      WHERE p.id=$1 AND c.user_id=$2 FOR UPDATE OF p`, [id, userId]);
  if (!result.rows[0]) throw new InputError("Podcast not found.", 404);
  return result.rows[0];
}

function requirePublishable(description: string, hasCover: boolean, categoryCount: number) {
  if (!description.trim() || !hasCover || !categoryCount) {
    throw new InputError("Publication requires a description, a validated cover and at least one active category.", 422);
  }
}

export async function changeStatus(userId: string, id: string, action: Action) {
  await transaction(async client => {
    await checkCreator(client,userId,action==="publish");
    const show = await lockShow(client, userId, id);
    const transition = transitions[action];
    if (!transition.from.some(status => status === show.status)) throw new InputError("The status changed. Refresh and try again.", 409);
    if (action === "publish") {
      if(!(await client.query("SELECT id FROM podcasts WHERE id=$1 AND moderation='allowed'",[id])).rowCount)
        throw new InputError("A moderator has restricted this podcast.",403);
      const active = await client.query(`SELECT k.id FROM categories k JOIN podcast_categories pc ON pc.category_id=k.id
        WHERE pc.podcast_id=$1 AND k.is_active FOR SHARE OF k`, [id]);
      requirePublishable(show.description, Boolean(show.cover_image_key), active.rows.length);
    }
    await client.query(`UPDATE podcasts SET status=$2, updated_at=now(),
      published_at=CASE WHEN $2='published' THEN now() END,
      archived_at=CASE WHEN $2='archived' THEN now() END WHERE id=$1`, [id, transition.to]);
  });
}

export async function saveShow(userId: string, id: string | undefined, data: z.infer<typeof podcastSchema>, file?: File) {
  const result = await getPool().query<{ id: string }>(`
    SELECT c.id FROM creators c WHERE c.user_id=$1 AND ($2::text IS NULL OR
      EXISTS (SELECT 1 FROM podcasts p WHERE p.id=$2 AND p.creator_id=c.id))`, [userId, id]);
  const creator = result.rows[0];
  if (!creator) throw new InputError("Podcast or creator not found.", 404);
  if (file) await claimUpload(userId);
  const cover = file ? await stageCover(file) : null;
  const showId = id ?? crypto.randomUUID();
  try {
    await transaction(async client => {
      await checkCreator(client,userId);
      const existing = id ? await lockShow(client, userId, id) : null;
      if (existing?.status === "archived") throw new InputError("Restore this podcast before editing.", 409);
      const active = await client.query("SELECT id FROM categories WHERE id=ANY($1::text[]) AND is_active FOR SHARE", [data.categories]);
      if (active.rows.length !== data.categories.length) throw new InputError("Choose active categories only.");
      if (existing?.status === "published") {
        await checkCreator(client,userId,true);
        requirePublishable(data.description, Boolean(cover || existing.cover_image_key), data.categories.length);
      }
      if (cover) {
        const claimed = await client.query("DELETE FROM artwork_cleanup WHERE object_key=$1 AND retry_at > now()", [cover.key]);
        if (!claimed.rowCount) throw new InputError("Artwork expired. Upload it again.");
      }
      const values = [showId, data.title.normalize(), data.description.normalize(), cover?.key, cover?.size];
      if (existing) {
        await client.query(`UPDATE podcasts SET title=$2, description=$3, cover_image_key=coalesce($4, cover_image_key),
          cover_bytes=coalesce($5, cover_bytes), updated_at=now() WHERE id=$1`, values);
        if (cover && existing.cover_image_key) {
          await client.query("INSERT INTO artwork_cleanup (object_key) VALUES ($1)", [existing.cover_image_key]);
        }
        await client.query("DELETE FROM podcast_categories WHERE podcast_id=$1 AND category_id IN (SELECT id FROM categories WHERE is_active)", [showId]);
      } else {
        const prefix = data.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 48).replace(/^-|-$/g, "") || "podcast";
        await client.query(`INSERT INTO podcasts (id, title, description, cover_image_key, cover_bytes, creator_id, slug)
          VALUES ($1,$2,$3,$4,$5,$6,$7)`, [...values, creator.id, `${prefix}-${showId}`]);
      }
      await client.query("INSERT INTO podcast_categories (podcast_id,category_id) SELECT $1, unnest($2::text[])", [showId, data.categories]);
    });
  } catch (error) {
    if (cover) await cleanCovers(cover.key);
    throw error;
  }
  if (cover) await cleanCovers();
  return showId;
}
