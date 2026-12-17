import type { Track } from "./listening";
import { publicPodcast, publicEpisode, trackFields } from "./episodes";
import { getPool } from "./db";
import type { Status } from "./validations/podcast";

export type Creator = { name: string; slug: string; biography: string; avatar: string | null };
export type Category = { id: string; name: string; slug: string };
export type PublicCreator = Creator & { id: string; shows: number; latest: string };
export type Topic = Category & { description: string; shows: number; episodes: number };
export type Podcast = {
  restricted?: boolean; followers?: number; latest: Track | null; id: string; title: string; slug: string; description: string; language: string;
  status: Status; updated: Date; art: string | null; creator: string; username: string; categories: Category[];
};
export type Query = Record<string, string | string[] | undefined>;

export function pageNumber(value: Query[string]) {
  return typeof value === "string" && /^\d{1,6}$/.test(value) ? Math.max(1, Number(value)) : 1;
}

export function searchTerm(value: Query[string]) {
  return typeof value === "string" ? value.trim().slice(0, 100).normalize() : "";
}

export async function categories() {
  return (await getPool().query<Category>("SELECT id, name, slug FROM categories WHERE is_active ORDER BY display_order,name")).rows;
}

const profile = "c.display_name AS name, c.slug, c.biography, c.avatar_url AS avatar";
export async function ownCreator(userId: string) {
  return (await getPool().query<Creator>(`SELECT ${profile} FROM creators c WHERE user_id = $1`, [userId])).rows[0];
}

export async function publicCreators({ username, ids, category, limit = 6 }: {
  username?: string; ids?: string[]; category?: string; limit?: number;
} = {}) {
  return (await getPool().query<PublicCreator>(`
    SELECT c.id, ${profile}, latest.shows, latest.title AS latest FROM creators c
    JOIN LATERAL (
      SELECT title, count(*) OVER ()::int AS shows, published_at
      FROM podcasts p WHERE creator_id=c.id AND ${publicPodcast}
      ORDER BY published_at DESC,id LIMIT 1
    ) latest ON true
    WHERE ($1::text IS NULL OR c.slug=$1) AND ($2::text[] IS NULL OR c.id=ANY($2))
      AND ($3::text IS NULL OR EXISTS (SELECT 1 FROM podcasts p JOIN podcast_categories pc ON pc.podcast_id=p.id
        JOIN categories k ON k.id=pc.category_id WHERE k.is_active AND k.slug=$3 AND ${publicPodcast} AND p.creator_id=c.id))
    ORDER BY array_position($2,c.id), latest.published_at DESC,c.id LIMIT $4`, [username,ids,category,limit])).rows;
}

export async function publicTopics(ids?: string[]) {
  return (await getPool().query<Topic>(`
    SELECT k.id,k.slug,k.name,k.description,count(DISTINCT p.id)::int AS shows,count(e.id)::int AS episodes
    FROM categories k LEFT JOIN podcast_categories pc ON pc.category_id=k.id
    LEFT JOIN podcasts p ON p.id=pc.podcast_id AND ${publicPodcast}
    LEFT JOIN episodes e ON e.podcast_id=p.id AND ${publicEpisode}
    WHERE k.is_active AND ($1::text[] IS NULL OR k.id=ANY($1))
    GROUP BY k.id ORDER BY k.display_order,k.name,k.id LIMIT 100`,[ids])).rows;
}

type Collection = {
  ids?: string[]; featured?: boolean; sort?: string; limit?: number;
  q?: string; category?: string; username?: string; slug?: string; page?: number;
};
type Owner = { userId: string; status?: string; id?: string; oldest?: boolean };

async function selectShows({ ids, featured, sort: order, limit=10, q = "", category, username, slug, page = 1 }: Collection, owner?: Owner) {
  const visibility = owner ? "c.user_id = $1" : publicPodcast+" AND $1::text IS NULL";
  const sort = owner ? (owner.oldest ? "p.updated_at ASC" : "p.updated_at DESC") :
    featured ? "p.featured_order, p.featured_at DESC" : ids ? "array_position($9,p.id)" :
    order==="alphabetical" ? "p.title_key" : order==="oldest" ? "p.published_at" : "p.published_at DESC";
  const result = await getPool().query<Podcast>(`
    SELECT ${owner ? "(SELECT count(*)::int FROM podcast_follows WHERE podcast_id=p.id) AS followers," : ""}
      p.id, p.title, p.slug, p.description, p.status, p.moderation='restricted' AS restricted, p.language, p.updated_at AS updated,
      c.display_name AS creator, c.slug AS username,
      (SELECT row_to_json(latest) FROM (
        SELECT ${trackFields} FROM episodes e WHERE e.podcast_id=p.id AND ${publicEpisode}
        ORDER BY e.published_at DESC,e.id LIMIT 1
      ) latest) AS latest,
      CASE WHEN p.cover_image_key IS NOT NULL THEN '/api/artwork/' || p.id || '?v=' ||
        extract(epoch FROM p.updated_at)::text END AS art,
      coalesce((SELECT json_agg(json_build_object('id', k.id, 'name', k.name, 'slug', k.slug) ORDER BY k.name)
        FROM podcast_categories pc JOIN categories k ON pc.category_id = k.id
        WHERE pc.podcast_id = p.id AND k.is_active), '[]') AS categories
    FROM podcasts p JOIN creators c ON p.creator_id = c.id
    WHERE ${visibility} AND ($2::text IS NULL OR p.id = $2)
      AND ($3::text IS NULL OR p.status = $3) AND ($4::text IS NULL OR p.slug = $4)
      AND ($5::text IS NULL OR c.slug = $5)
      AND ($6::text IS NULL OR EXISTS (SELECT 1 FROM podcast_categories pc JOIN categories k ON k.id = pc.category_id
        WHERE pc.podcast_id = p.id AND k.slug = $6 AND k.is_active))
      AND ($7='' OR strpos(lower(p.title || ' ' || p.description || ' ' || c.display_name), lower($7)) > 0)
      AND ($9::text[] IS NULL OR p.id=ANY($9)) AND (NOT $10 OR p.is_featured)
    ORDER BY ${sort}, p.id LIMIT $11 OFFSET $8`,
    [owner?.userId, owner?.id, owner?.status, slug, username, category, q, (page - 1) * limit, ids, !!featured, limit+1]);
  return result.rows;
}

export function publishedShows(params: Collection = {}) {
  return selectShows(params);
}

export function ownedShows(owner: Owner, params: Collection = {}) {
  return selectShows(params, owner);
}

export async function dashboardCounts(userId: string) {
  const { rows } = await getPool().query<Record<string, number>>(`
    SELECT count(*)::int AS total, count(*) FILTER (WHERE status='published')::int AS published,
      count(*) FILTER (WHERE status='draft')::int AS draft, count(*) FILTER (WHERE status='archived')::int AS archived
    FROM podcasts p JOIN creators c ON c.id = p.creator_id WHERE c.user_id = $1`, [userId]);
  return rows[0];
}
