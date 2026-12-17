import { getPool } from "./db";
import { publicCreators, publishedShows } from "./catalog";
import { episodeSources, publicPodcast, publicEpisode, publishedEpisodes } from "./episodes";

export const activitySql = `
  WITH activity AS (
    SELECT CASE WHEN grouping(e.id)=0 THEN 'episode'
                WHEN grouping(p.id)=0 THEN 'podcast' ELSE 'creator' END AS kind,
      coalesce(e.id,p.id,c.id) AS id,count(DISTINCT coalesce('u'||h.user_id,'g'||h.guest_hash)) AS listeners,
      count(*) AS plays,max(h.qualified_at) AS recent
    FROM ${episodeSources}
    JOIN listening_sessions h ON h.episode_id=e.id
    WHERE ${publicEpisode} AND h.duration_ms=e.duration_seconds*1000
      AND h.qualified_at BETWEEN now()-interval '7 days' AND now()
      AND ($1::text IS NULL OR EXISTS (SELECT 1 FROM podcast_categories pc JOIN categories k ON pc.category_id=k.id
        WHERE pc.podcast_id=p.id AND k.slug=$1 AND k.is_active))
    GROUP BY GROUPING SETS ((e.id),(p.id),(c.id))
    HAVING count(DISTINCT coalesce('u'||h.user_id,'g'||h.guest_hash))>=2
  ), ranked AS (
    SELECT kind,id,row_number() OVER(PARTITION BY kind ORDER BY listeners DESC,plays DESC,recent DESC,id) AS position FROM activity
  ) SELECT kind,id FROM ranked WHERE position<=5 ORDER BY position,kind`;

export async function activity(category?: string) {
  const {rows} = await getPool().query<{kind:string;id:string}>(activitySql,[category]);
  const ids = (kind:string) => rows.filter(row=>row.kind===kind).map(row=>row.id);
  const podcasts=ids("podcast"), episodes=ids("episode"), creators=ids("creator");
  const [shows,tracks,people] = await Promise.all([
    podcasts.length ? publishedShows({ids:podcasts}) : [],
    episodes.length ? publishedEpisodes({ids:episodes}) : [],
    publicCreators(creators.length ? {ids:creators} : {category}),
  ]);
  return { shows, tracks, people, popular:!!creators.length };
}

// Only the verified viewer can supply the history for this request. Return public shows only.
export async function recommendations(userId: string | null, displayed: string[]) {
  const {rows} = await getPool().query<{id:string;personal:boolean}>(`
    WITH recent AS (
      SELECT p.id FROM ${episodeSources} JOIN listening_history h ON h.episode_id=e.id
      WHERE h.user_id=$1 AND h.position_seconds>0 AND h.duration_seconds=e.duration_seconds AND ${publicEpisode}
      ORDER BY h.last_listened_at DESC,e.id LIMIT 20
    ), interests AS (
      SELECT pc.category_id, count(*) AS weight FROM recent r JOIN podcast_categories pc ON pc.podcast_id=r.id
      GROUP BY pc.category_id
    ), candidates AS (
      SELECT p.id,p.is_featured,p.published_at,min(k.slug) AS topic,max(i.weight) AS affinity,
        (SELECT e.published_at FROM episodes e WHERE e.podcast_id=p.id AND ${publicEpisode}
          ORDER BY e.published_at DESC,e.id LIMIT 1) AS latest
      FROM podcasts p JOIN podcast_categories pc ON p.id=pc.podcast_id
      JOIN categories k ON k.id=pc.category_id AND k.is_active LEFT JOIN interests i ON i.category_id=k.id
      WHERE ${publicPodcast} AND NOT p.id=ANY($2::text[]) AND p.id NOT IN (SELECT id FROM recent)
      GROUP BY p.id
    ), diverse AS (
      SELECT id,affinity,is_featured,greatest(latest,published_at) AS fresh,
        row_number() OVER(PARTITION BY topic ORDER BY affinity DESC NULLS LAST,is_featured DESC,
          greatest(latest,published_at) DESC,id) AS slot FROM candidates
    ) SELECT id,affinity IS NOT NULL AS personal FROM diverse
      ORDER BY affinity DESC NULLS LAST,slot,is_featured DESC,fresh DESC,id LIMIT 5`,[userId,displayed]);
  const personal=rows.some(row=>row.personal);
  const ids=rows.filter(row=>row.personal===personal).map(row=>row.id);
  return {personal, shows:ids.length ? await publishedShows({ids}) : []};
}
