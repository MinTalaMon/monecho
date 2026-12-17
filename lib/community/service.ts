import {transaction,getPool} from "../db";
import {InputError} from "../input-error";
import {episodeSources,publicPodcast,publicEpisode} from "../episodes";
import {charge,missing,visibleEpisode,visiblePodcast} from "./access";
import {notify,mark} from "./notifications";
import {lockComment,writeComment} from "./comments";
import {changeList} from "./playlists";
import type {Actor,Command} from "./schema";
import type {Engagement} from "./options";

export async function engagement(user:string|null,shows:string[],episodes:string[]) {
  const [podcasts,tracks]=await Promise.all([
    shows.length ? getPool().query<Engagement>(`SELECT p.id,count(f.id)::int AS count,
      coalesce(bool_or(f.user_id=$1),false) AS active
      FROM podcasts p LEFT JOIN podcast_follows f ON f.podcast_id=p.id
      WHERE ${publicPodcast} AND p.id=ANY($2) GROUP BY p.id`,[user,shows]) : null,
    episodes.length ? getPool().query<Engagement>(`SELECT e.id,count(l.id)::int AS count,
      coalesce(bool_or(l.user_id=$1),false) AS active,
      EXISTS(SELECT 1 FROM bookmarks b WHERE b.user_id=$1 AND b.episode_id=e.id) AS saved
      FROM ${episodeSources} LEFT JOIN episode_likes l ON l.episode_id=e.id
      WHERE ${publicEpisode} AND e.id=ANY($2) GROUP BY e.id`,[user,episodes]) : null,
  ]);
  return {shows:podcasts?.rows ?? [],episodes:tracks?.rows ?? []};
}

export function mutate(user:Actor,data:Command) {
  return transaction(async db=>{
    const actor=user.id;
    const {action}=data;
    await charge(db,actor,"all",120);
    switch(data.action) {
      case "follow": {
        const {owner}=await visiblePodcast(db,data.id);
        if(data.active) {
          const added=await db.query("INSERT INTO podcast_follows(user_id,podcast_id) VALUES($1,$2) ON CONFLICT DO NOTHING",[actor,data.id]);
          if(added.rowCount) await notify(db,owner,actor,"follow",data.id,actor+":"+data.id);
        } else await db.query("DELETE FROM podcast_follows WHERE user_id=$1 AND podcast_id=$2",[actor,data.id]);
        break;
      }
      case "like": case "save": {
        await visibleEpisode(db,data.id);
        const table=action==="like"?"episode_likes":"bookmarks";
        await db.query(data.active ?
          `INSERT INTO ${table}(user_id,episode_id) VALUES($1,$2) ON CONFLICT DO NOTHING` :
          `DELETE FROM ${table} WHERE user_id=$1 AND episode_id=$2`,[actor,data.id]);
        break;
      }
      case "comment": case "editComment": case "deleteComment": case "hide": case "restore":
        if(action==="comment" || action==="editComment") await charge(db,actor,"comments",12);
        return writeComment(db,user,data);
      case "report": {
        await charge(db,actor,"reports",5);
        const {id,target}=data;
        if(target==="episode") await visibleEpisode(db,id);
        if(target==="podcast") await visiblePodcast(db,id);
        if(target==="creator" && !(await db.query(`SELECT id FROM podcasts p WHERE creator_id=$1 AND ${publicPodcast} LIMIT 1 FOR SHARE`,[id])).rowCount) missing();
        if(target==="comment") {
          const item=await lockComment(db,id);
          const ownHidden=item.status==="hidden" && item.hidden_by===actor && item.owner===actor;
          if(!ownHidden && (item.status!=="visible" || (item.rootStatus && !["visible","deleted","removed"].includes(item.rootStatus)))) missing();
        }
        const result=await db.query(`INSERT INTO reports(reporter_id,target_type,podcast_id,episode_id,creator_id,comment_id,reason,description)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING`,
          [actor,target,target==="podcast"?id:null,target==="episode"?id:null,target==="creator"?id:null,
            target==="comment"?id:null,data.reason,data.description]);
        if(!result.rowCount) throw new InputError("You already have an open report for this item.",409);
        break;
      }
      case "read": case "dismiss": await mark(db,actor,data.id,action==="dismiss"); break;
      case "readAll": await mark(db,actor); break;
      default: return changeList(db,actor,data);
    }
    return {};
  });
}
