import type {PoolClient} from "pg";
import { getPool } from "../db";
import { episodeSources,publicEpisode,publicPodcast } from "../episodes";
import type {Notice} from "./options";
import {missing} from "./access";

export async function notify(db:PoolClient,recipient:string,actor:string,type:string,podcast:string,
  key:string,episode?:string,comment?:string) {
  if(recipient===actor) return;
  await db.query(`INSERT INTO notifications(recipient_id,actor_id,type,podcast_id,episode_id,comment_id,event_key)
    VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,[recipient,actor,type,podcast,episode,comment,type+":"+key]);
}

const inbox = `FROM notifications n JOIN podcasts p ON p.id=n.podcast_id
  LEFT JOIN episodes e ON e.id=n.episode_id AND e.podcast_id=p.id
  LEFT JOIN comments m ON m.id=n.comment_id AND m.episode_id=e.id
  LEFT JOIN comments root ON root.id=m.parent_id
  JOIN profiles a ON a.user_id=n.actor_id
  WHERE n.recipient_id=$1 AND n.dismissed_at IS NULL AND ${publicPodcast}
    AND (n.episode_id IS NULL OR (${publicEpisode}))
    AND (n.comment_id IS NULL OR (m.status='visible' AND (root.id IS NULL OR root.status IN ('visible','deleted','removed')))
      OR (n.type='hide' AND m.status='hidden' AND m.user_id=$1))`;

export async function notifications(user:string,page?:number) {
  const db=getPool();
  await db.query(`INSERT INTO notifications(recipient_id,actor_id,type,podcast_id,episode_id,event_key,created_at)
    SELECT $1,c.user_id,'episode',p.id,e.id,'episode:'||e.id,e.first_published_at FROM ${episodeSources}
    JOIN podcast_follows f ON f.podcast_id=p.id AND f.user_id=$1
    WHERE ${publicEpisode} AND c.user_id<>$1 AND e.first_published_at>=f.created_at
      AND NOT EXISTS(SELECT 1 FROM notifications n WHERE recipient_id=$1 AND event_key='episode:'||e.id)
    ORDER BY e.first_published_at DESC,e.id LIMIT 100 ON CONFLICT DO NOTHING`,[user]);
  const count=await db.query<{unread:number}>(`SELECT ((SELECT count(*) ${inbox} AND n.read_at IS NULL)+
    (SELECT count(*) FROM moderation_notices WHERE recipient_id=$1 AND dismissed_at IS NULL AND read_at IS NULL))::int AS unread`,[user]);
  const items=page ? (await db.query<Notice>(`SELECT n.id,n.type,n.read_at IS NOT NULL AS read,n.created_at AS date,
    a.display_name AS actor,coalesce(e.title,p.title) AS title,
    CASE WHEN e.id IS NULL THEN '/podcasts/'||p.slug ELSE '/episodes/'||e.id||
      CASE WHEN n.type IN ('reply','comment','restore') THEN '?thread='||coalesce(m.parent_id,m.id)||'#comments' ELSE '' END END AS href
    ${inbox}
    UNION ALL SELECT id,'moderation',read_at IS NOT NULL,created_at,'MonEcho',message,'/notifications'
    FROM moderation_notices WHERE recipient_id=$1 AND dismissed_at IS NULL
    ORDER BY date DESC,id LIMIT 11 OFFSET $2`,[user,(page-1)*10])).rows : [];
  return {unread:count.rows[0].unread,items:items.slice(0,10),more:items.length>10};
}

export async function mark(db:PoolClient,user:string,id?:string,dismiss=false) {
  const result=await db.query(`UPDATE notifications SET ${dismiss?"dismissed_at":"read_at"}=now()
    WHERE recipient_id=$1 AND dismissed_at IS NULL AND ($2::text IS NULL OR id=$2)
      AND ($2 IS NOT NULL OR read_at IS NULL)`,[user,id]);
  if(!id || !result.rowCount) {
    const extra=await db.query(`UPDATE moderation_notices SET ${dismiss?"dismissed_at":"read_at"}=now()
      WHERE recipient_id=$1 AND dismissed_at IS NULL AND ($2::text IS NULL OR id=$2)
      AND ($2 IS NOT NULL OR read_at IS NULL)`,[user,id]);
    if(id && !extra.rowCount) missing();
  }
}
