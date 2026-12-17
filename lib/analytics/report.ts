import { getPool } from "../db";
import { InputError } from "../input-error";
import { visibleComment } from "../community/comments";
import { period,type Filter,type Period } from "./filters";

export type Metrics={
  plays:number;listeners:number;hours:number;average:number|null;completed:number;completion:number|null;
};
type Growth={gained:number;lost:number;net:number};
type Social={likes:number;saves:number;comments:number};
export type Performance=Metrics & Social & {
  id:string;title:string;podcast:string;showId:string;art:string|null;published:string|null;
};
export type Podcast=Metrics & Growth & {id:string;title:string;followers:number};
export type Point=Metrics & Growth & {label:string};
export type Report={
  dates:Period;current:Metrics & Growth;previous:Metrics & Growth;
  totals:Social & {followers:number;podcasts:number;episodes:number};
  episodes:Performance[];top:Performance[];recent:Performance[];podcasts:Podcast[];followed:Podcast[];
  options:{id:string;title:string}[];series:Point[];retention:number[]|null;
};

export const measures=`count(qualified_at)::int AS plays,
  count(DISTINCT listener) FILTER (WHERE qualified_at IS NOT NULL)::int AS listeners,
  coalesce(sum(active_ms),0)/3600000.0 AS hours,
  avg(active_ms) FILTER (WHERE qualified_at IS NOT NULL)/1000.0 AS average,
  count(completed_at)::int AS completed,100.0*count(completed_at)/nullif(count(qualified_at),0) AS completion`;
const changes=`count(*) FILTER(WHERE event_type='follow')::int AS gained,
  count(*) FILTER(WHERE event_type='unfollow')::int AS lost,
  sum(CASE WHEN event_type='follow' THEN 1 ELSE -1 END)::int AS net`;
const playback=`coalesce(a.plays,0) AS plays,coalesce(a.listeners,0) AS listeners,
  coalesce(a.hours,0) AS hours,a.average,coalesce(a.completed,0) AS completed,a.completion`;
const growth=`coalesce(g.gained,0) AS gained,coalesce(g.lost,0) AS lost,coalesce(g.net,0) AS net`;

export function reportStatement(user:string,f:Filter,d:Period,download=false) {
  const sort=({plays:"plays",listeners:"listeners",hours:"hours",average:"average",completion:"completion",
    published:"published",likes:"likes",saves:"saves",comments:"comments"} as const)[f.sort];
  const aggregate=(source:string,order:string,paging:string)=>
    `coalesce((SELECT json_agg(r) FROM (SELECT * FROM ${source} ORDER BY ${order},id ${paging}) r),'[]')`;
  const text=`WITH owned AS (
    SELECT p.id,p.title,p.id IN (SELECT id FROM public_podcasts) AS eligible,p.cover_image_key FROM podcasts p JOIN creators c ON c.id=p.creator_id
    WHERE c.user_id=$1
  ), shows AS (
    SELECT * FROM owned WHERE ($2::text IS NULL OR id=$2)
    AND ($3::text IS NULL OR EXISTS(SELECT 1 FROM episodes WHERE podcast_id=owned.id AND id=$3))
  ), tracks AS (
    SELECT e.id,e.title,p.id AS "showId",p.title AS podcast,to_char(e.first_published_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS published,
      (p.eligible AND e.moderation='allowed' AND e.status='published' AND e.audio_status='ready') AS live,
      CASE WHEN e.artwork_object_key IS NOT NULL THEN '/api/episodes/'||e.id||'/artwork'
        WHEN p.cover_image_key IS NOT NULL THEN '/api/artwork/'||p.id END AS art
    FROM shows p JOIN episodes e ON e.podcast_id=p.id WHERE ($3 IS NULL OR e.id=$3)
  ), sessions AS (
    SELECT t."showId" AS show_id,t.id AS track_id,s.started_at>=$4::timestamptz AS current_period,
      date_trunc($7,s.started_at AT TIME ZONE 'UTC') AS bucket,coalesce('u'||s.user_id,'g'||s.guest_hash) AS listener,
      s.active_ms,s.qualified_at,s.completed_at,s.segments
    FROM tracks t JOIN listening_sessions s ON s.episode_id=t.id
    WHERE s.started_at>=$6::timestamptz AND s.started_at<$5::timestamptz
  ), follows AS (
    SELECT f.podcast_id AS show_id,f.event_type,f.created_at>=$4 AS current_period,
      date_trunc($7,f.created_at AT TIME ZONE 'UTC') AS bucket
    FROM shows p JOIN podcast_follow_events f ON f.podcast_id=p.id
    WHERE f.created_at>=$6 AND f.created_at<$5
  ), summary AS (
    SELECT k.current_period,${playback},${growth}
    FROM (VALUES(true),(false)) k(current_period)
    LEFT JOIN (SELECT current_period,${measures} FROM sessions GROUP BY current_period) a USING(current_period)
    LEFT JOIN (SELECT current_period,${changes} FROM follows GROUP BY current_period) g USING(current_period)
  ), timeline AS (
    SELECT to_char(greatest(b.bucket,$4::timestamptz AT TIME ZONE 'UTC'),'YYYY-MM-DD') AS label,${playback},${growth}
    FROM generate_series(date_trunc($7,$4::timestamptz AT TIME ZONE 'UTC'),
      ($5::timestamptz AT TIME ZONE 'UTC')-interval '1 day',('1 '||$7)::interval) b(bucket)
    LEFT JOIN (SELECT bucket,${measures} FROM sessions WHERE current_period GROUP BY bucket) a USING(bucket)
    LEFT JOIN (SELECT bucket,${changes} FROM follows WHERE current_period GROUP BY bucket) g USING(bucket)
  ), podcasts AS (
    SELECT p.id,p.title,${playback},${growth},coalesce(f.followers,0) AS followers FROM shows p
    LEFT JOIN (SELECT show_id,${measures} FROM sessions WHERE current_period GROUP BY show_id) a ON p.id=a.show_id
    LEFT JOIN (SELECT show_id,${changes} FROM follows WHERE current_period GROUP BY show_id) g ON p.id=g.show_id
    LEFT JOIN (SELECT podcast_id,count(*) AS followers FROM podcast_follows JOIN shows ON podcast_id=shows.id
      GROUP BY podcast_id) f ON p.id=f.podcast_id
  ), performance AS (
    SELECT t.*,${playback},coalesce(l.likes,0) AS likes,coalesce(b.saves,0) AS saves,coalesce(c.comments,0) AS comments
    FROM tracks t
    LEFT JOIN (SELECT track_id,${measures} FROM sessions WHERE current_period GROUP BY track_id) a ON a.track_id=t.id
    LEFT JOIN (SELECT episode_id,count(*) AS likes FROM episode_likes l JOIN tracks x ON x.id=l.episode_id GROUP BY episode_id) l ON l.episode_id=t.id
    LEFT JOIN (SELECT episode_id,count(*) AS saves FROM bookmarks b JOIN tracks x ON x.id=b.episode_id GROUP BY episode_id) b ON b.episode_id=t.id
    LEFT JOIN (SELECT m.episode_id,count(*) AS comments FROM comments m JOIN tracks x ON x.id=m.episode_id
      LEFT JOIN comments root ON root.id=m.parent_id WHERE ${visibleComment} GROUP BY m.episode_id) c ON c.episode_id=t.id
  )
  SELECT
    (SELECT row_to_json(s) FROM summary s WHERE current_period) AS current,
    (SELECT row_to_json(s) FROM summary s WHERE NOT current_period) AS previous,
    (SELECT json_build_object('likes',coalesce(sum(likes),0),'saves',coalesce(sum(saves),0),
      'comments',coalesce(sum(comments),0),'episodes',count(*) FILTER(WHERE live),
      'podcasts',(SELECT count(*) FROM shows WHERE eligible),
      'followers',(SELECT coalesce(sum(followers),0) FROM podcasts)) FROM performance) AS totals,
    (SELECT json_agg(t ORDER BY label) FROM timeline t) AS series,
    ${aggregate("performance",sort+" DESC NULLS LAST","LIMIT $8 OFFSET $9")} AS episodes,
    ${aggregate("performance","plays DESC","LIMIT 5")} AS top,
    ${aggregate("performance WHERE live","published DESC NULLS LAST","LIMIT 3")} AS recent,
    ${aggregate("podcasts","plays DESC","LIMIT $8 OFFSET $10")} AS podcasts,
    ${aggregate("podcasts","followers DESC","LIMIT 5")} AS followed,
    (SELECT coalesce(json_agg(o),'[]') FROM
      (SELECT id,title FROM owned ORDER BY (id=$2) DESC,title,id LIMIT 100) o) AS options,
    CASE WHEN $3 IS NOT NULL AND (SELECT listeners FROM summary WHERE current_period)>=5 THEN
      (SELECT json_agg(percentage ORDER BY i) FROM
        (SELECT i,100.0*count(*) FILTER(WHERE (segments & (1<<i))<>0)/count(*) AS percentage
          FROM sessions CROSS JOIN generate_series(0,9) i WHERE current_period AND qualified_at IS NOT NULL GROUP BY i) bins)
    END AS retention`;
  return {text,values:[user,f.podcast,f.episode,d.from+"T00:00:00Z",d.until+"T00:00:00Z",
    d.previous+"T00:00:00Z",d.unit,download?5001:11,download?0:(f.page-1)*10,download?0:(f.shows-1)*10]};
}

export async function report(user:string,f:Filter,download=false):Promise<Report> {
  const db=getPool();
  const first=(await db.query("SELECT to_char(applied_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS day FROM schema_migrations WHERE filename='0009_creator_analytics.sql'")).rows[0].day;
  const dates=period(f,first);
  const data=(await db.query<Report>(reportStatement(user,f,dates,download))).rows[0];
  if((f.podcast || f.episode) && !data.followed.length) throw new InputError("Report unavailable.",404);
  if(download && (data.podcasts.length>5000 || data.episodes.length>5000))
    throw new InputError("Export too large. Choose a podcast or episode.",422);
  return {...data,dates};
}
