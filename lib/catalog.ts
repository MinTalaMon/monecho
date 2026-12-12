import { getPool } from "./db";
import type { Status } from "./validations/podcast";

export type Creator = { name: string; slug: string; biography: string; avatar: string | null };
export type Category = { id: string; name: string; slug: string };
export type Podcast = {
  id: string; title: string; slug: string; description: string; language: string;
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
  return (await getPool().query<Category>("SELECT id, name, slug FROM categories WHERE is_active ORDER BY name")).rows;
}

const profile = "c.display_name AS name, c.slug, c.biography, c.avatar_url AS avatar";
export async function ownCreator(userId: string) {
  return (await getPool().query<Creator>(`SELECT ${profile} FROM creators c WHERE user_id = $1`, [userId])).rows[0];
}

export async function publicCreators({ username, q = "", page = 1 }: { username?: string; q?: string; page?: number } = {}) {
  return (await getPool().query<Creator>(`
    SELECT ${profile} FROM creators c
    WHERE ($1::text IS NULL OR c.slug = $1)
      AND strpos(lower(c.display_name || ' ' || c.slug), lower($2)) > 0
      AND EXISTS (SELECT 1 FROM podcasts p WHERE p.creator_id = c.id AND p.status = 'published')
    ORDER BY c.display_name, c.id LIMIT 11 OFFSET $3`, [username, q, (page - 1) * 10])).rows;
}

type Collection = {
  q?: string; category?: string; username?: string; slug?: string; page?: number;
};
type Owner = { userId: string; status?: string; id?: string; oldest?: boolean };

async function selectShows({ q = "", category, username, slug, page = 1 }: Collection, owner?: Owner) {
  const visibility = owner ? "c.user_id = $1" : "p.status = 'published' AND $1::text IS NULL";
  const sort = owner ? (owner.oldest ? "p.updated_at ASC" : "p.updated_at DESC") : "p.published_at DESC";
  const result = await getPool().query<Podcast>(`
    SELECT p.id, p.title, p.slug, p.description, p.status, p.language, p.updated_at AS updated,
      c.display_name AS creator, c.slug AS username,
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
      AND strpos(lower(p.title || ' ' || p.description || ' ' || c.display_name), lower($7)) > 0
    ORDER BY ${sort}, p.id LIMIT 11 OFFSET $8`,
    [owner?.userId, owner?.id, owner?.status, slug, username, category, q, (page - 1) * 10]);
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
