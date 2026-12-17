import {getPool} from "../db";
import {publishedShows} from "../catalog";
import {episodeSources,publicPodcast,publicEpisode,publishedEpisodes} from "../episodes";
import {visibleComment} from "./comments";

export async function following(user:string,q:string,page:number,updated:boolean) {
  const {rows}=await getPool().query<{id:string;date:Date}>(`SELECT p.id,f.created_at AS date
    FROM podcast_follows f JOIN podcasts p ON p.id=f.podcast_id JOIN creators c ON c.id=p.creator_id
    WHERE f.user_id=$1 AND ${publicPodcast} AND ($2='' OR strpos(p.title_key,catalog_key($2))>0
      OR strpos(catalog_key(c.display_name),catalog_key($2))>0)
    ORDER BY ${updated?`greatest(p.updated_at,(SELECT e.published_at FROM episodes e WHERE e.podcast_id=p.id AND ${publicEpisode}
      ORDER BY e.published_at DESC,e.id LIMIT 1))`:"f.created_at"} DESC,f.id LIMIT 11 OFFSET $3`,[user,q,(page-1)*10]);
  const shows=rows.length ? await publishedShows({ids:rows.slice(0,10).map(row=>row.id)}) : [];
  return {items:shows.map(show=>({show,date:rows.find(x=>x.id===show.id)!.date})),more:rows.length>10};
}

export async function libraryEpisodes(user:string,section:"saved"|"liked"|"feed",page=1) {
  const feed=section==="feed";
  const source=feed?"podcast_follows i ON i.podcast_id=p.id AND e.first_published_at>=i.created_at":
    (section==="saved"?"bookmarks":"episode_likes")+" i ON i.episode_id=e.id";
  const {rows}=await getPool().query<{id:string;date:Date}>(`SELECT e.id,${feed?"e.first_published_at":"i.created_at"} AS date
    FROM ${episodeSources} JOIN ${source} WHERE i.user_id=$1 AND ${publicEpisode}
    ORDER BY date DESC,e.id LIMIT 11 OFFSET $2`,[user,(page-1)*10]);
  const items=rows.length ? await publishedEpisodes({ids:rows.slice(0,10).map(row=>row.id)}) : [];
  return {items,dates:new Map(rows.map(row=>[row.id,row.date])),more:rows.length>10};
}

export async function studioCommunity(user:string) {
  const {rows}=await getPool().query<{followers:number;likes:number;comments:number}>(`WITH shows AS (
    SELECT p.id FROM podcasts p JOIN creators c ON c.id=p.creator_id WHERE c.user_id=$1 AND ${publicPodcast}
  ), tracks AS (SELECT e.id FROM ${episodeSources} WHERE c.user_id=$1 AND ${publicEpisode})
  SELECT (SELECT count(*)::int FROM podcast_follows WHERE podcast_id IN (SELECT id FROM shows)) AS followers,
    (SELECT count(*)::int FROM episode_likes WHERE episode_id IN (SELECT id FROM tracks)) AS likes,
    (SELECT count(*)::int FROM comments m LEFT JOIN comments root ON root.id=m.parent_id
      WHERE m.episode_id IN (SELECT id FROM tracks) AND ${visibleComment}) AS comments`,[user]);
  return rows[0];
}

export async function commentOptions(user:string,podcast?:string,episode?:string) {
  return (await getPool().query<{id:string;title:string;podcast:string;show:string}>(`
    SELECT e.id,e.title,p.id AS podcast,p.title AS show FROM ${episodeSources}
    WHERE c.user_id=$1 AND ${publicEpisode}
    AND EXISTS(SELECT 1 FROM comments WHERE episode_id=e.id AND status IN ('visible','hidden'))
    ORDER BY (e.id=$3) DESC,(p.id=$2) DESC,e.published_at DESC,e.id LIMIT 100`,[user,podcast,episode])).rows;
}
