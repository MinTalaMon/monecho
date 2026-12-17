"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Trash2 } from "lucide-react";
import { timeLabel, type Entry } from "@/lib/listening";
import { usePlayer, useSnapshot } from "./provider";
import { TrackButton, TrackProgress } from "./buttons";

export function ListeningHistory({ compact=false }: { compact?:boolean }) {
  const player=usePlayer();
  const revision=useSnapshot(player.history.changes);
  const [page,setPage]=useState(1);
  const [retry,setRetry]=useState(0);
  const [data,setData]=useState<{items:Entry[];more:boolean;page:number}>();
  const [error,setError]=useState("");
  useEffect(()=>{
    let active=true;
    player.history.page(page,compact).then(result=>{
      if (!active) return;
      if (page>1 && !result.items.length) setPage(page-1);
      else setData({...result,page});
      setError("");
    }).catch(()=>{ if (active) setError("Couldn’t load listening history."); });
    return ()=>{ active=false; };
  },[player,revision,page,compact,retry]);

  async function remove(id?:string) {
    if (!id && !window.confirm("Clear all listening history? Your saved positions will be removed.")) return;
    try {
      await player.removeHistory(id);
      if (!id) setPage(1);
    } catch { setError("Couldn’t remove history. Check your connection."); }
  }

  if (error) return <div role="alert" className="actions">{error}
    <button className="pill outline-button" onClick={()=>setRetry(retry+1)}>Retry</button></div>;
  if (!data || data.page!==page) return compact ? null : <p role="status" className="skeleton">Loading history…</p>;
  if (!data.items.length) return compact ? null : <div className="empty"><p>You haven’t listened to any available episodes yet.</p>
    <Link href="/explore">Explore podcasts</Link></div>;
  return <section aria-label={compact ? "Continue listening" : "Listening history"}>
    <div className="section-heading">
      <h2>{compact ? "Continue listening" : "Recently listened"}</h2>
      {compact && !player.history.guest ? <Link href="/library/history">See all</Link> :
        <button className="pill outline-button destructive" onClick={()=>remove()}>{player.history.guest ? "Clear local history" : "Clear history"}</button>}
    </div>
    {data.items.slice(0,compact ? 4 : 10).map(item=>
      <article className="history-item" key={item.id}>
        {item.art && <Image alt={item.title+" artwork"} width={72} height={72} unoptimized src={item.art}/>}
        <div className="min-w-0 grow">
          <Link href={"/episodes/"+item.id} className="font-bold" lang="mnw">{item.title}</Link>
          <p className="muted">{item.podcast} · {timeLabel(item.seconds)}</p>
          {!compact && item.progress && <time className="muted" dateTime={new Date(item.progress.at).toISOString()}>
            {new Date(item.progress.at).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})}
          </time>}
          <TrackProgress track={item}/>
        </div>
        <div className="track-actions">
          <TrackButton track={item} variant="history"/>
          {!compact && <button className="track-icon" aria-label={"Remove from history "+item.title}
            onClick={()=>remove(item.id)}><Trash2 size={18}/></button>}
        </div>
      </article>)}
    {!compact && <nav aria-label="History pages" className="actions mt-4">
      {page>1 && <button className="pill outline-button" onClick={()=>setPage(page-1)}>Previous</button>}
      <span>Page {page}</span>
      {data.more && <button className="pill outline-button" onClick={()=>setPage(page+1)}>Next</button>}
    </nav>}
  </section>;
}
