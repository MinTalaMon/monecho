import { getPool } from "./db";
import type { Status } from "./validations/podcast";

export type Episode = {
  restricted?:boolean; likes?:number; comments?:number;
  id: string; title: string; description: string; number: number | null; season: number | null;
  podcast: string; podcastId: string; podcastSlug: string; creator: string; username: string; parent: Status;
  status: Status; audio: "pending" | "uploaded" | "validating" | "ready" | "failed";
  seconds: number | null; bitrate: number | null; bytes: number | null; updated: Date; published: Date | null;
  art: string | null;
};
type Filter = { ids?: string[]; limit?: number; id?: string; podcast?: string; exclude?: string; q?: string; category?: string;
  status?: string; sort?: string; page?: number; review?: boolean };

export const publicPodcast = "p.status='published' AND p.id IN (SELECT id FROM public_podcasts)";
export const publicEpisode = "e.status='published' AND e.moderation='allowed' AND e.audio_status='ready' AND "+publicPodcast;
export const episodeSources = "episodes e JOIN podcasts p ON e.podcast_id=p.id JOIN creators c ON c.id=p.creator_id";
export const trackFields = `e.id,e.title,e.duration_seconds AS seconds,p.title AS podcast,c.display_name AS creator,
  CASE WHEN e.artwork_object_key IS NOT NULL THEN '/api/episodes/' || e.id || '/artwork?v=' || extract(epoch FROM e.updated_at)::text
    WHEN p.cover_image_key IS NOT NULL THEN '/api/artwork/' || p.id || '?v=' || extract(epoch FROM p.updated_at)::text END AS art`;

async function list(filter: Filter, owner: string | null) {
  const sort = owner !== null
    ? filter.sort === "published" ? "e.published_at DESC NULLS LAST" : filter.sort === "updated" ? "e.updated_at DESC" : "e.created_at DESC"
    : filter.ids ? "array_position($10,e.id)" : filter.sort === "alphabetical" ? "e.title_key"
    : filter.sort === "oldest" ? "e.published_at ASC" : "e.published_at DESC";
  return (await getPool().query<Episode>(`
    SELECT ${owner!==null ? `(SELECT count(*)::int FROM episode_likes WHERE episode_id=e.id) AS likes,
      (SELECT count(*)::int FROM comments m LEFT JOIN comments root ON root.id=m.parent_id
       WHERE m.episode_id=e.id AND m.status='visible' AND (root.id IS NULL OR root.status IN ('visible','deleted','removed'))) AS comments,` : ""}
      ${trackFields},e.description,e.episode_number AS number,e.season_number AS season,
      p.id AS "podcastId",p.slug AS "podcastSlug",p.status AS parent,
      c.slug AS username,e.status,(e.moderation='restricted' OR p.moderation='restricted') AS restricted,e.audio_status AS audio,
      e.bitrate_kbps AS bitrate,e.audio_file_size AS bytes,
      e.updated_at AS updated,e.published_at AS published
    FROM ${episodeSources}
    WHERE ${owner === null ? `$1::text IS NULL AND ${publicEpisode}` : "c.user_id=$1"}
      AND ($2::text IS NULL OR e.id=$2) AND ($3::text IS NULL OR p.id=$3)
      AND ($4::text IS NULL OR e.id<>$4) AND ($5::text IS NULL OR e.status=$5)
      AND ($6='' OR strpos(lower(e.title || ' ' || e.description || ' ' || p.title || ' ' || c.display_name),lower($6))>0)
      AND ($10::text[] IS NULL OR e.id=ANY($10))
      AND ($7::text IS NULL OR EXISTS(SELECT 1 FROM podcast_categories pc JOIN categories k ON k.id=pc.category_id
        WHERE pc.podcast_id=p.id AND k.is_active AND k.slug=$7))
      AND (NOT $8 OR (e.status='draft' AND e.audio_status<>'ready'))
    ORDER BY ${sort},e.id LIMIT $11 OFFSET $9`, [owner, filter.id,filter.podcast,filter.exclude,filter.status,
      filter.q ?? "",filter.category,!!filter.review,((filter.page ?? 1)-1)*(filter.limit ?? 10), filter.ids, (filter.limit ?? 10)+1])).rows;
}
export function publishedEpisodes(filter: Filter = {}) { return list(filter,null); }
export function ownedEpisodes(owner: string, filter: Filter = {}) { return list(filter,owner); }

export async function episodeCounts(owner: string) {
  return (await getPool().query<Record<string,number>>(`SELECT count(*)::int AS total,
    count(*) FILTER (WHERE e.status='published')::int AS published,
    count(*) FILTER (WHERE e.status='draft')::int AS draft,
    count(*) FILTER (WHERE e.status='archived')::int AS archived,
    count(*) FILTER (WHERE e.status='draft' AND e.audio_status<>'ready')::int AS review
    FROM ${episodeSources} WHERE c.user_id=$1`, [owner])).rows[0];
}

export async function podcastOptions(owner: string) {
  return (await getPool().query<{id:string;title:string}>(`SELECT p.id,p.title FROM podcasts p JOIN creators c
    ON c.id=p.creator_id WHERE c.user_id=$1 ORDER BY p.title,p.id`, [owner])).rows;
}

export async function mediaKey(id: string, owner: string | null, audio: boolean) {
  const { rows } = await getPool().query<{key:string | null}>(`SELECT
    ${audio ? "e.audio_object_key" : "e.artwork_object_key"} AS key FROM ${episodeSources}
    WHERE e.id=$1 AND ((${publicEpisode}) OR c.user_id=$2) AND (NOT $3 OR e.audio_status='ready')`, [id,owner,audio]);
  return rows[0]?.key;
}
