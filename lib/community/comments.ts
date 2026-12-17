import type { PoolClient } from "pg";
import { getPool } from "../db";
import { episodeSources, publicEpisode } from "../episodes";
import { InputError } from "../input-error";
import { missing, visibleEpisode } from "./access";
import { notify } from "./notifications";
import type { Actor, Command } from "./schema";

type CommentAction=Extract<Command,{action:"comment"|"editComment"|"deleteComment"|"hide"|"restore"}>;

export async function lockComment(db:PoolClient,id:string) {
  const {rows}=await db.query<{episode_id:string;parent_id:string|null;user_id:string;status:string;hidden_by:string|null}>(
    "SELECT episode_id,parent_id,user_id,status,hidden_by FROM comments WHERE id=$1 FOR UPDATE",[id]);
  const item=rows[0] ?? missing();
  const info=await visibleEpisode(db,item.episode_id);
  const root=item.parent_id ? (await db.query("SELECT status FROM comments WHERE id=$1 FOR SHARE",[item.parent_id])).rows[0] : null;
  return {...item,...info,rootStatus:root?.status as string|undefined};
}

export async function writeComment(db:PoolClient,user:Actor,data:CommentAction) {
  const {id,action}=data;
  if(action==="comment") {
    const {podcast,owner}=await visibleEpisode(db,id);
    const parent=data.parent ? await lockComment(db,data.parent) : null;
    if(parent && (parent.episode_id!==id || parent.status!=="visible" || (parent.rootStatus && parent.rootStatus!=="visible"))) missing();
    const {rows}=await db.query<{id:string}>(`INSERT INTO comments(user_id,episode_id,parent_id,content,request_id)
      VALUES($1,$2,$3,$4,$5) ON CONFLICT(user_id,request_id) DO NOTHING RETURNING id`,
      [user.id,id,parent?.parent_id ?? data.parent,data.content,data.requestId]);
    const comment=rows[0]?.id;
    if(!comment) return {};
    if(parent) await notify(db,parent.user_id,user.id,"reply",podcast,comment,id,comment);
    if(parent?.user_id!==owner) await notify(db,owner,user.id,"comment",podcast,comment,id,comment);
    return {id:comment};
  }
  const item=await lockComment(db,id);
  if(action==="hide" || action==="restore") {
    if(!(await db.query("SELECT id FROM creators WHERE user_id=$1 AND publishing<>'suspended' FOR SHARE",[user.id])).rowCount)
      throw new InputError("Creator access required.",403);
    if(!["creator","admin"].includes(user.role) || item.owner!==user.id) throw new InputError("Creator access required.",403);
    const hide=action==="hide";
    if(hide ? item.status!=="visible" : item.status!=="hidden" || item.hidden_by!==user.id) missing();
    await db.query("UPDATE comments SET status=$2,hidden_by=$3,updated_at=now() WHERE id=$1",
      [id,hide?"hidden":"visible",hide?user.id:null]);
    const log=await db.query("INSERT INTO comment_moderation(comment_id,actor_id,action) VALUES($1,$2,$3) RETURNING id",[id,user.id,action]);
    await notify(db,item.user_id,user.id,action,item.podcast,log.rows[0].id,item.episode_id,id);
  } else {
    if(item.user_id!==user.id || item.status!=="visible" || (item.rootStatus && !["visible","deleted","removed"].includes(item.rootStatus))) missing();
    if(data.action==="editComment")
      await db.query("UPDATE comments SET content=$2,updated_at=now(),edited_at=now() WHERE id=$1",[id,data.content]);
    else await db.query("UPDATE comments SET status='deleted',content='',deleted_at=now(),updated_at=now() WHERE id=$1",[id]);
  }
  return {};
}

export type CommentItem={
  id:string; parent:string|null; name:string|null; avatar:string|null; content:string; status:string;
  mine:boolean; edited:boolean; date:Date; episode:string; title:string; podcast:string; show:string;
  replies:number; restorable:boolean; canReply:boolean;
};
const source=`FROM ${episodeSources} JOIN comments m ON m.episode_id=e.id
  JOIN profiles a ON a.user_id=m.user_id LEFT JOIN comments root ON root.id=m.parent_id`;
export const visibleComment="m.status='visible' AND (root.id IS NULL OR root.status IN ('visible','deleted','removed'))";
const fields=`m.id,m.parent_id AS parent,m.status,CASE WHEN m.status='removed' THEN '' ELSE m.content END AS content,m.created_at AS date,e.id AS episode,e.title,p.title AS podcast,p.id AS show,
  m.status='visible' AND coalesce(root.status='visible',true) AS "canReply",
  coalesce(m.hidden_by=$1,false) AS restorable,
  CASE WHEN m.status NOT IN ('deleted','removed') THEN a.display_name END AS name,
  CASE WHEN m.status NOT IN ('deleted','removed') THEN a.avatar_url END AS avatar,
  m.status='visible' AND m.user_id=$1 AS mine,m.edited_at IS NOT NULL AS edited,
  (SELECT count(*)::int FROM comments r WHERE r.parent_id=m.id AND r.status='visible') AS replies`;

export async function discussion(episode:string,user:string|null,page:number,oldest:boolean,thread?:string) {
  const db=getPool();
  const count=await db.query(`SELECT count(*)::int AS total ${source} WHERE ${publicEpisode} AND e.id=$1 AND ${visibleComment}`,[episode]);
  const roots=(await db.query<CommentItem>(`SELECT ${fields} ${source} WHERE ${publicEpisode} AND e.id=$2 AND m.parent_id IS NULL
    AND (m.status='visible' OR (m.status IN ('deleted','removed') AND EXISTS(SELECT 1 FROM comments r WHERE r.parent_id=m.id AND r.status='visible')))
    AND ($3::text IS NULL OR m.id=$3)
    ORDER BY m.created_at ${oldest?"ASC":"DESC"},m.id LIMIT 11 OFFSET $4`,[user,episode,thread,thread?0:(page-1)*10])).rows;
  const replies=roots.length ? (await db.query<CommentItem>(`SELECT children.* FROM unnest($3::text[]) ids(id)
    CROSS JOIN LATERAL (SELECT ${fields} ${source} WHERE e.id=$2 AND ${publicEpisode} AND m.parent_id=ids.id
      AND ${visibleComment} ORDER BY m.created_at,m.id LIMIT $4 OFFSET $5) children
    ORDER BY children.date,children.id`,[user,episode,roots.slice(0,10).map(x=>x.id),thread?11:3,thread?(page-1)*10:0])).rows : [];
  return {total:count.rows[0].total as number,roots:roots.slice(0,10),replies:replies.slice(0,thread?10:30),
    more:thread?replies.length>10:roots.length>10};
}

export async function studioComments(user:string,page:number,podcast?:string,episode?:string) {
  return (await getPool().query<CommentItem>(`SELECT ${fields} ${source}
    WHERE c.user_id=$1 AND ${publicEpisode} AND (m.status='visible' OR (m.status='hidden' AND m.hidden_by=$1))
    AND (root.id IS NULL OR root.status IN ('visible','deleted','removed') OR root.hidden_by=$1)
    AND ($2::text IS NULL OR p.id=$2) AND ($3::text IS NULL OR e.id=$3)
    ORDER BY m.created_at DESC,m.id LIMIT 11 OFFSET $4`,[user,podcast,episode,(page-1)*10])).rows;
}
