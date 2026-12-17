"use client";

import {useRouter} from "next/navigation";
import {ArrowUp,ArrowDown,Trash2,Play,ListPlus} from "lucide-react";
import {usePlayer,useSnapshot} from "../player/provider";
import type {Track} from "@/lib/listening";
import type {Playlist} from "@/lib/community/playlists";
import {useMutation} from "./provider";

export function PlaylistForm({list,episode}:{list?:Playlist;episode?:string}) {
  const {busy,error,run}=useMutation();
  const router=useRouter();
  return <form method="post" className="community-form studio-form" onSubmit={event=>{
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    const fields={title:String(data.get("title")),description:String(data.get("description"))};
    void run(list?{action:"editList",id:list.id,...fields}:{action:"createList",episode,...fields},({id})=>{
      router.replace("/library/playlists/"+id);router.refresh();
    });
  }}>
    <label>Playlist title<input required maxLength={100} name="title" defaultValue={list?.title}/></label>
    <label>Description (optional)<textarea rows={4} name="description" maxLength={500} defaultValue={list?.description}/></label>
    <p className="muted">Private · Only you can see this playlist.</p>
    {error && <p role="alert">{error}</p>}
    <button className="pill primary justify-self-start" disabled={busy}>{list?"Save changes":episode?"Create and add episode":"Create playlist"}</button>
  </form>;
}

export function PlaylistButtons({id,tracks}:{id:string;tracks:Track[]}) {
  const player=usePlayer();
  const {restoring}=useSnapshot(player.state);
  const router=useRouter();
  const {busy,error,run}=useMutation();
  return <div className="actions">
    <button className="pill primary" disabled={restoring || !tracks.length} onClick={()=>player.playlist(tracks,true)}><Play size={18}/>Play all</button>
    <button className="pill outline-button" disabled={restoring || !tracks.length} onClick={()=>player.playlist(tracks,false)}><ListPlus size={18}/>Add to queue</button>
    <button className="community-button" disabled={busy} onClick={()=>{
      if(confirm("Delete this private playlist and its episode list?")) void run({action:"deleteList",id},()=>{
        router.replace("/library/playlists");router.refresh();
      });
    }}><Trash2 size={17}/>Delete playlist</button>
    {error && <p role="alert">{error}</p>}
  </div>;
}

export function EntryButtons({id,entry,position,total}:{id:string;entry:string;position:number;total:number}) {
  const {run,busy,error}=useMutation();
  return <div className="community-actions">
    <span className="muted">Episode {position} of {total}</span>
    <button className="community-button" aria-label={"Move episode "+position+" up"} disabled={busy || position===1}
      onClick={()=>run({action:"moveEntry",entry,id,direction:-1})}><ArrowUp size={18}/></button>
    <button className="community-button" aria-label={"Move episode "+position+" down"} disabled={busy || position===total}
      onClick={()=>run({action:"moveEntry",entry,id,direction:1})}><ArrowDown size={18}/></button>
    <button className="community-button" disabled={busy} onClick={()=>{
      if(confirm("Remove this episode from the playlist?")) void run({action:"removeEntry",entry,id});
    }}><Trash2 size={16}/>Remove</button>
    {error && <p role="alert">{error}</p>}
  </div>;
}
