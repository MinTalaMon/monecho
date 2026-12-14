import { getPool } from "./db";
import type { Podcast, PublicCreator, Topic } from "./catalog";
import type { Episode } from "./episodes";
import { publishedShows, publicCreators, publicTopics } from "./catalog";
import { episodeSources, publicEpisode, publishedEpisodes } from "./episodes";
import { pageSize, type Kind, type SearchFilter, type Suggestion } from "./validations/search";

const needle = "catalog_key($1)";
const matches = (field: string) => `strpos(${field},${needle})>0`;
const nameRank = (field: string) => `CASE WHEN ${field}=${needle} THEN 1
  WHEN starts_with(${field},${needle}) THEN 2 WHEN ${matches(field)} THEN 3 ELSE 6 END`;
const creatorName = "catalog_key(c.display_name)";
const creatorRank = `least(${nameRank(creatorName)},${nameRank("c.slug")})`;
const creatorVisible = `EXISTS(SELECT 1 FROM podcasts p WHERE p.creator_id=c.id AND p.status='published'
  AND ($2::text IS NULL OR p.id IN (SELECT podcast_id FROM selected)))`;
const inCategory = "($2::text IS NULL OR p.id IN (SELECT podcast_id FROM selected))";
const selected = `selected AS (
  SELECT pc.podcast_id FROM podcast_categories pc JOIN categories k ON k.id=pc.category_id
  WHERE k.is_active AND k.slug=$2
)`;

// Only IDs and ranking columns travel through the union. Hydrate the current page in sets.
function mediaBranch(episodes: boolean, searching: boolean) {
  const item = episodes ? "e" : "p";
  const related = `p.id IN (SELECT podcast_id FROM related)${episodes ? " OR "+matches("p.title_key") : ""}`;
  const rank = searching ? `least(${nameRank(item+".title_key")},
    CASE WHEN ${related} THEN 4 WHEN ${matches(item+".description_key")} THEN 5 ELSE 6 END)` : "1";
  return `SELECT '${episodes ? "episodes" : "podcasts"}' AS kind, ${item}.id,
      ${item}.title_key AS label, ${item}.published_at AS date, ${rank} AS rank
    FROM ${episodes ? episodeSources : "podcasts p"}
    WHERE ${episodes ? publicEpisode : "p.status='published'"} AND ${inCategory}`;
}

const ordering = {
  relevance: "rank,date DESC NULLS LAST,label",
  newest: "date DESC NULLS LAST,label",
  oldest: "date ASC NULLS LAST,label",
  alphabetical: "label",
};

export function searchStatement(filter: SearchFilter) {
  const { q, sort, tab, category, page } = filter;
  const branches: Record<Kind,string> = {
    podcasts: mediaBranch(false,!!q),
    episodes: mediaBranch(true,!!q),
    creators: `SELECT 'creators' AS kind,c.id,${creatorName} AS label,NULL::timestamptz AS date,
      ${q ? `least(${creatorRank},CASE WHEN ${matches("catalog_key(c.biography)")} THEN 5 ELSE 6 END)` : "1"} AS rank
      FROM creators c WHERE ${creatorVisible}`,
    categories: `SELECT 'categories' AS kind,k.id,catalog_key(k.name) AS label,NULL::timestamptz AS date,
      ${q ? `least(${nameRank("catalog_key(k.name)")},CASE WHEN ${matches("catalog_key(k.description)")} THEN 5 ELSE 6 END)` : "1"} AS rank
      FROM categories k WHERE k.is_active AND ($2::text IS NULL OR k.slug=$2)`,
  };
  const union = tab==="all" ? Object.values(branches).join(" UNION ALL ") : branches[tab];
  return {
    text: `WITH ${selected}, related AS (
      SELECT p.id AS podcast_id FROM podcasts p JOIN creators c ON c.id=p.creator_id
        WHERE p.status='published' AND (${matches(creatorName)} OR ${matches("c.slug")})
      UNION ALL SELECT pc.podcast_id FROM podcast_categories pc JOIN categories k ON k.id=pc.category_id
        WHERE k.is_active AND ${matches("catalog_key(k.name)")}
    )
    SELECT kind,id,count(*) OVER ()::int AS total FROM (${union}) hits
      WHERE rank<=5 ORDER BY ${ordering[sort]},kind,id LIMIT $3 OFFSET $4`,
    values: [q,category || null,pageSize,(page-1)*pageSize],
  };
}

export type SearchResult =
  | { kind:"podcasts"; item:Podcast }
  | { kind:"episodes"; item:Episode }
  | { kind:"creators"; item:PublicCreator }
  | { kind:"categories"; item:Topic };

export async function search(filter: SearchFilter) {
  const {rows} = await getPool().query<{kind: Kind; id: string; total: number}>(searchStatement(filter));
  const ids = (kind: Kind) => rows.filter(row => row.kind===kind).map(row => row.id);
  const podcasts = ids("podcasts"), episodes = ids("episodes"), creators = ids("creators"), topics = ids("categories");
  const [shows, tracks, people, categories] = await Promise.all([
    podcasts.length ? publishedShows({ids:podcasts,limit:pageSize}) : [],
    episodes.length ? publishedEpisodes({ids:episodes,limit:pageSize}) : [],
    creators.length ? publicCreators({ids:creators,limit:pageSize}) : [],
    topics.length ? publicTopics(topics) : [],
  ]);
  const found = new Map<string, SearchResult>();
  for (const item of shows) found.set("podcasts:"+item.id,{kind:"podcasts",item});
  for (const item of tracks) found.set("episodes:"+item.id,{kind:"episodes",item});
  for (const item of people) found.set("creators:"+item.id,{kind:"creators",item});
  for (const item of categories) found.set("categories:"+item.id,{kind:"categories",item});
  const results = rows.flatMap(({kind,id}) => found.get(kind+":"+id) ?? []);
  return { results, total: rows[0]?.total ?? 0 };
}

export function suggestionStatement(q: string) {
  const titleFilter = (field: string) =>
    `search_pairs(${field}) @> search_pairs(${needle}) AND ${matches(field)}`;
  // Reserve two places per kind so common show titles cannot crowd out categories.
  const branches = [
    `SELECT 'podcasts' AS kind,p.title AS label,'/podcasts/'||p.slug AS href,${nameRank("p.title_key")} AS rank
      FROM podcasts p WHERE p.status='published' AND ${titleFilter("p.title_key")}`,
    `SELECT 'episodes' AS kind,e.title AS label,'/episodes/'||e.id AS href,${nameRank("e.title_key")} AS rank
      FROM ${episodeSources} WHERE ${publicEpisode} AND ${titleFilter("e.title_key")}`,
    `SELECT 'creators' AS kind,c.display_name AS label,'/creators/'||c.slug AS href,${creatorRank} AS rank
      FROM creators c WHERE (${matches(creatorName)} OR ${matches("c.slug")})
        AND EXISTS(SELECT 1 FROM podcasts p WHERE p.creator_id=c.id AND p.status='published')`,
    `SELECT 'categories' AS kind,k.name AS label,'/categories/'||k.slug AS href,${nameRank("catalog_key(k.name)")} AS rank
      FROM categories k WHERE k.is_active AND ${matches("catalog_key(k.name)")}`,
  ];
  const union = branches.map(sql => "("+sql+" ORDER BY rank,label,href LIMIT 2)").join(" UNION ALL ");
  return {text:`SELECT kind,label,href FROM (${union}) matches ORDER BY rank,label,href LIMIT 8`,values:[q]};
}

export async function suggestions(q: string) {
  return (await getPool().query<Suggestion>(suggestionStatement(q))).rows;
}
