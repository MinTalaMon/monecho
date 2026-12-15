import type {PoolClient} from "pg";
import {getPool} from "../db";
import {InputError} from "../input-error";
import {publicEpisode,publishedEpisodes} from "../episodes";
import {queueLimit} from "../listening";
import {visibleEpisode,missing} from "./access";
import type {Command} from "./schema";

type PlaylistAction=Extract<Command,{action:"createList"|"editList"|"deleteList"|"addEntry"|"removeEntry"|"moveEntry"}>;

export async function changeList(db:PoolClient,user:string,data:PlaylistAction) {
  if(data.action==="createList") {
    const result=await db.query<{id:string}>("INSERT INTO playlists(user_id,title,description) VALUES($1,$2,$3) RETURNING id",
      [user,data.title,data.description]);
    if(data.episode) {
      await visibleEpisode(db,data.episode);
      await db.query("INSERT INTO playlist_episodes(playlist_id,episode_id,position) VALUES($1,$2,1)",[result.rows[0].id,data.episode]);
    }
    return result.rows[0];
  }
  const {id}=data;
  const owned=await db.query("SELECT id FROM playlists WHERE id=$1 AND user_id=$2 FOR UPDATE",[id,user]);
  if(!owned.rowCount) missing();
  if(data.action==="deleteList") {
    await db.query("DELETE FROM playlists WHERE id=$1 AND user_id=$2",[id,user]);
    return {};
  }
  if(data.action==="editList") {
    await db.query("UPDATE playlists SET title=$2,description=$3,updated_at=clock_timestamp() WHERE id=$1",[id,data.title,data.description]);
    return {id};
  }
  const entries=(await db.query<{id:string;episode_id:string}>(
    "SELECT id,episode_id FROM playlist_episodes WHERE playlist_id=$1 ORDER BY position",[id])).rows;
  if(data.action==="addEntry") {
    await visibleEpisode(db,data.episode);
    if(entries.some(item=>item.episode_id===data.episode)) throw new InputError("Already in this playlist.",409);
    if(entries.length>=queueLimit) throw new InputError("This playlist is full.",409);
    await db.query("INSERT INTO playlist_episodes(playlist_id,episode_id,position) VALUES($1,$2,$3)",[id,data.episode,entries.length+1]);
  } else {
    const index=entries.findIndex(item=>item.id===data.entry);
    if(index<0) missing();
    const [entry]=entries.splice(index,1);
    if(data.action==="removeEntry") {
      await db.query("DELETE FROM playlist_episodes WHERE playlist_id=$1 AND id=$2",[id,entry.id]);
    } else {
      const next=index+data.direction;
      if(next<0 || next>entries.length) throw new InputError("Cannot move further.",409);
      entries.splice(next,0,entry);
    }
    await db.query(`UPDATE playlist_episodes m SET position=v.pos FROM unnest($2::text[]) WITH ORDINALITY v(id,pos)
      WHERE m.playlist_id=$1 AND m.id=v.id AND m.position<>v.pos`,[id,entries.map(item=>item.id)]);
  }
  await db.query("UPDATE playlists SET updated_at=clock_timestamp() WHERE id=$1",[id]);
  return {id};
}

export type Playlist={id:string;title:string;description:string;created:Date;updated:Date;size:number;seconds:number;available:number};
export async function lists(user:string,page=1,id?:string) {
  return (await getPool().query<Playlist>(`SELECT l.id,l.title,l.description,l.created_at AS created,l.updated_at AS updated,
    count(m.id)::int AS size,count(e.id) FILTER(WHERE ${publicEpisode})::int AS available,
    coalesce(sum(e.duration_seconds) FILTER(WHERE ${publicEpisode}),0)::int AS seconds
    FROM (SELECT * FROM playlists WHERE user_id=$1 AND ($2::text IS NULL OR id=$2)
      ORDER BY updated_at DESC,id LIMIT 11 OFFSET $3) l
    LEFT JOIN playlist_episodes m ON m.playlist_id=l.id LEFT JOIN episodes e ON e.id=m.episode_id
    LEFT JOIN podcasts p ON p.id=e.podcast_id GROUP BY l.id,l.title,l.description,l.created_at,l.updated_at
    ORDER BY l.updated_at DESC,l.id`,[user,id,(page-1)*10])).rows;
}

export async function entries(user:string,id:string) {
  const {rows}=await getPool().query<{id:string;episode:string}>(`SELECT m.id,m.episode_id AS episode
    FROM playlist_episodes m JOIN playlists l ON l.id=m.playlist_id WHERE l.user_id=$1 AND l.id=$2
    ORDER BY position LIMIT 50`,[user,id]);
  const episodes=rows.length ? await publishedEpisodes({ids:rows.map(x=>x.episode),limit:queueLimit}) : [];
  return rows.map(row=>({entry:row.id,item:episodes.find(ep=>ep.id===row.episode)}));
}
