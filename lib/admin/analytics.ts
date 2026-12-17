import {getPool} from "../db";
import {period,filters,type Period} from "../analytics/filters";
import {measures} from "../analytics/report";
import {cell} from "../analytics/csv";
import {publicEpisode,episodeSources} from "../episodes";
import {InputError} from "../input-error";

export const labels={
  registrations:"New registrations",active:"Active users",creators:"New creators",suspended:"Account suspensions",
  podcasts:"New podcasts",episodes:"New episodes",plays:"Qualified plays",listeners:"Unique listeners",
  hours:"Listening hours",average:"Average seconds",completion:"Completion (%)",follows:"Follows",likes:"Likes",
  comments:"Comments",bookmarks:"Bookmarks",playlists:"Playlists created",reports:"Reports submitted",pending:"Still pending",
  resolved:"Resolved",dismissed:"Dismissed",actions:"Moderation actions",resolution:"Mean hours to close"
};
export const snapshots={users:"Registered users",suspended:"Suspended users",creators:"Creators",podcasts:"Podcasts",live:"Public podcasts",
  episodes:"Episodes",ready:"Public episodes",comments:"Comments",pending:"Pending reports",queue:"Targets awaiting review"};
type Metrics=Record<keyof typeof labels,number|null>;
type Point={label:string;registrations:number;podcasts:number;episodes:number;plays:number};
type Rank={label:string;value:number};
type Result={totals:Record<keyof typeof snapshots,number>;current:Metrics;previous:Metrics;series:Point[];shows:Rank[];tracks:Rank[];categories:Rank[];reasons:Rank[]};

export function platformStatement(d:Period) {
  const within=(field:string)=>field+">=w.lo AND "+field+"<w.hi";
  const count=(table:string,where="true",field="created_at")=>"(SELECT count(*) FROM "+table+" WHERE "+within(field)+" AND "+where+")";
  const json=(sql:string)=>"coalesce((SELECT json_agg(x) FROM ("+sql+") x),'[]')";
  const ranked=(sql:string)=>json(sql+" ORDER BY value DESC,label LIMIT 8");
  const trend=(table:string,field:string)=>`SELECT date_trunc($4,${field} AT TIME ZONE 'UTC') bucket,count(*) n
      FROM ${table} WHERE ${field}>=$1 AND ${field}<$2 GROUP BY 1`;
  const text=`WITH windows AS (
    VALUES ($1::timestamptz,$2::timestamptz,true),($3::timestamptz,$1::timestamptz,false)
  ), listens AS MATERIALIZED (
    SELECT episode_id,started_at,started_at>=$1 AS recent,coalesce('u'||user_id,'g'||guest_hash) listener,
      active_ms,qualified_at,completed_at FROM listening_sessions WHERE started_at>=$3 AND started_at<$2
  ), summary AS (
    SELECT w.recent,
      ${count('"user"',"true",'"createdAt"')} registrations,
      (SELECT count(DISTINCT user_id) FROM sign_in_days WHERE day>=(w.lo AT TIME ZONE 'UTC')::date AND day<(w.hi AT TIME ZONE 'UTC')::date) active,
      ${count("creators")} creators,${count("moderation_actions","action='suspendAccount'")} suspended,
      ${count("podcasts")} podcasts,${count("episodes")} episodes,
      ${count("podcast_follow_events","event_type='follow'")} follows,${count("episode_likes")} likes,
      ${count("comments")} comments,${count("bookmarks")} bookmarks,${count("playlists")} playlists,
      ${count("moderation_actions")} actions,a.*,r.*
    FROM windows w(lo,hi,recent)
    CROSS JOIN LATERAL (SELECT ${measures} FROM listens l WHERE l.recent=w.recent) a
    CROSS JOIN LATERAL (SELECT count(*) reports,count(*) FILTER(WHERE status='pending') pending,
      count(*) FILTER(WHERE status='resolved') resolved,count(*) FILTER(WHERE status='dismissed') dismissed,
      avg(extract(epoch FROM resolved_at-created_at))/3600 resolution FROM reports WHERE ${within("created_at")}) r
  ), dates AS (
    SELECT generate_series(date_trunc($4,$1::timestamptz AT TIME ZONE 'UTC'),
      date_trunc($4,($2::timestamptz AT TIME ZONE 'UTC')-interval '1 second'),('1 '||$4)::interval) bucket
  ), popular AS (
    SELECT episode_id,count(qualified_at) value FROM listens WHERE recent AND qualified_at IS NOT NULL GROUP BY episode_id
  )
  SELECT (SELECT row_to_json(s) FROM summary s WHERE recent) AS current,
    (SELECT row_to_json(s) FROM summary s WHERE NOT recent) AS previous,
    json_build_object('users',(SELECT count(*) FROM "user"),'suspended',(SELECT count(*) FROM "user" WHERE suspended),
      'creators',(SELECT count(*) FROM creators),'podcasts',(SELECT count(*) FROM podcasts),'live',(SELECT count(*) FROM public_podcasts),
      'episodes',(SELECT count(*) FROM episodes),'ready',(SELECT count(*) FROM ${episodeSources} WHERE ${publicEpisode}),
      'comments',(SELECT count(*) FROM comments),'pending',(SELECT count(*) FROM reports WHERE status='pending'),
      'queue',(SELECT count(DISTINCT (target_type,coalesce(podcast_id,episode_id,creator_id,comment_id))) FROM reports WHERE status IN ('pending','under_review'))) totals,
    ${json(`SELECT to_char(bucket,'YYYY-MM-DD') label,coalesce(u.n,0) registrations,coalesce(p.n,0) podcasts,coalesce(e.n,0) episodes,coalesce(l.n,0) plays
      FROM dates LEFT JOIN (${trend('"user"','"createdAt"')}) u USING(bucket)
      LEFT JOIN (${trend("podcasts","published_at")}) p USING(bucket)
      LEFT JOIN (${trend("episodes","first_published_at")}) e USING(bucket)
      LEFT JOIN (${trend("(SELECT * FROM listens WHERE qualified_at IS NOT NULL) q","started_at")}) l USING(bucket) ORDER BY bucket`)} series,
    ${ranked("SELECT e.title label,value FROM popular JOIN episodes e ON e.id=episode_id")} tracks,
    ${ranked("SELECT p.title label,sum(value) value FROM popular JOIN episodes e ON e.id=episode_id JOIN podcasts p ON p.id=e.podcast_id GROUP BY p.id")} shows,
    ${ranked("SELECT k.name label,count(*) value FROM categories k JOIN podcast_categories pc ON pc.category_id=k.id JOIN podcasts p ON p.id=pc.podcast_id WHERE p.created_at>=$1 AND p.created_at<$2 GROUP BY k.id")} categories,
    ${ranked("SELECT reason label,count(*) value FROM reports WHERE created_at>=$1 AND created_at<$2 GROUP BY reason")} reasons`;
  return {text,values:[d.from+"T00:00:00Z",d.until+"T00:00:00Z",d.previous+"T00:00:00Z",d.unit]};
}
export async function platform(input:Record<string,unknown>) {
  if(Object.keys(input).some(key=>!["range","from","to"].includes(key))) throw new InputError("Use only date filters.");
  const f=filters(input);
  const first=(await getPool().query(`SELECT least(min("createdAt"),now()) AS start FROM "user"`)).rows[0].start;
  const dates=period(f,first.toISOString().slice(0,10));
  const data=(await getPool().query<Result>(platformStatement(dates))).rows[0];
  return {...data,dates,range:f.range};
}
export function platformCsv(data:Awaited<ReturnType<typeof platform>>){
  const rows:(number|string|null)[][]=[["From UTC","Through UTC","Metric","Value","Previous period"]];
  for(const key of Object.keys(labels) as (keyof Metrics)[]) rows.push([data.dates.from,data.dates.to,labels[key],data.current[key],data.range==="all"?null:data.previous[key]]);
  for(const key of Object.keys(snapshots) as (keyof typeof snapshots)[]) rows.push(["Now","",snapshots[key],data.totals[key],null]);
  return "\uFEFF"+rows.map(r=>r.map(cell).join(",")).join("\r\n")+"\r\n";
}
