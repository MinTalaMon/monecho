"use client";

import {useRef,useState} from "react";
import {usePathname,useRouter} from "next/navigation";
import Link from "next/link";
import {Heart,Bookmark,Flag,ListMusic,Plus,Check,X} from "lucide-react";
import {reasons,type ReportTarget} from "@/lib/community/options";
import {useEngagement,useMutation} from "./provider";

export function EngagementControls({id,title,show=false,detail=false}:{id:string;title:string;show?:boolean;detail?:boolean}) {
  const key=(show?"show:":"episode:")+id;
  const state=useEngagement(key);
  const {busy,error,client,run}=useMutation();
  const router=useRouter();
  const path=usePathname();
  function change(action:"follow"|"like"|"save",active:boolean) {
    void run({action,id,active},()=>{
      client.apply(key,action,active);
      if(path.startsWith("/library/")) router.refresh();
    });
  }
  if(state===null) return <button className="muted underline" onClick={()=>client.observe(key)}>Retry community controls</button>;
  const active=!!state?.active;
  const saved=!!state?.saved;
  const Icon=show?(active?Check:Plus):Heart;
  const label=show?(active?"Unfollow":"Follow"):(active?"Unlike":"Like");
  const save=saved?"Remove from saved":"Save";
  const count=state?.count;
  return <div className={"community-actions"+(detail?" prominent":"")}>
    <button type="button" className="community-button" disabled={busy || !state} aria-pressed={active}
      aria-label={label+" "+title+(!show && !detail?" · "+(count??"…")+(count===1?" like":" likes"):"")} title={label} onClick={()=>change(show?"follow":"like",!active)}>
      <Icon size={18} fill={active && !show?"currentColor":"none"}/>{(show || detail) && label}
      {!show && !detail && <span>{count ?? "…"}</span>}
    </button>
    {(show || detail) && <span className="muted">{count ?? "…"} {show?"follower":"like"}{count!==1?"s":""}</span>}
    {!show && <>
      <button type="button" className="community-button" disabled={busy || !state} aria-pressed={saved}
        title={save} aria-label={save+" "+title} onClick={()=>change("save",!saved)}>
        <Bookmark size={18} fill={saved?"currentColor":"none"}/>{detail && (saved?"Saved":"Save")}</button>
      <PlaylistPicker id={id} title={title} detail={detail}/>
    </>}
    {error && <p className="feedback-error" role="alert">{error}</p>}
  </div>;
}

function PlaylistPicker({id,title,detail}:{id:string;title:string;detail:boolean}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const {client,run,busy,error,authenticated,setError}=useMutation();
  const [data,setData]=useState<{items:{id:string;title:string}[];more:boolean}>();
  const [page,setPage]=useState(1);
  const [done,setDone]=useState("");
  async function load(number:number) {
    setData(undefined);setError("");setPage(number);
    try {setData(await client.request("?view=lists&page="+number));}
    catch {setError("Could not load your playlists.");}
  }
  return <>
    <button className="community-button" type="button" title="Add to playlist" aria-label={"Add to playlist "+title}
      onClick={()=>{if(authenticated()){setDone("");dialog.current?.showModal();void load(1);}}}>
      <ListMusic size={19}/>{detail && "Add to playlist"}</button>
    <dialog ref={dialog} className="community-dialog" aria-label="Add to playlist">
      <div className="dialog-title"><h2>Add to playlist</h2><button aria-label="Close" onClick={()=>dialog.current?.close()}><X/></button></div>
      {done ? <p role="status">Added to {done}.</p> : <>
        <p className="muted mb-3">{title}</p>
        {!data && !error && <p role="status">Loading playlists…</p>}
        {data?.items.map(list=><button className="playlist-option" key={list.id} disabled={busy}
          onClick={()=>run({action:"addEntry",episode:id,id:list.id},()=>setDone(list.title))}>
          <ListMusic size={19}/>{list.title}</button>)}
        {data && !data.items.length && <p>No private playlists yet.</p>}
        <div className="actions">
          {page>1 && <button onClick={()=>load(page-1)}>Previous</button>}
          {data?.more && <button onClick={()=>load(page+1)}>Next</button>}
        </div>
        <Link className="pill outline-button" href={"/library/playlists/create?episode="+id}
          onClick={()=>document.querySelectorAll<HTMLDialogElement>("dialog[open]").forEach(d=>d.close())}><Plus size={18}/>New playlist</Link>
      </>}
      {error && <p role="alert">{error}</p>}
    </dialog>
  </>;
}

export function ReportButton({id,target}:{id:string;target:ReportTarget}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const {run,busy,error,authenticated,setError}=useMutation();
  const [done,setDone]=useState(false);
  return <>
    <button className="community-button" aria-label={"Report "+target} onClick={()=>{
      if(authenticated()){setError("");dialog.current?.showModal();}
    }}><Flag size={16}/>Report</button>
    <dialog className="community-dialog" ref={dialog} aria-label={"Report "+target}>
      <div className="dialog-title"><h2>Report {target}</h2><button aria-label="Close" onClick={()=>dialog.current?.close()}><X/></button></div>
      {done ? <p role="status">Your report has been submitted for review.</p> :
      <form method="post" className="community-form" onSubmit={e=>{
        e.preventDefault();
        const fields=new FormData(e.currentTarget);
        const reason=reasons.find(r=>r===fields.get("reason"));
        if(reason) void run({action:"report",id,target,reason,description:String(fields.get("description"))},()=>setDone(true));
      }}>
        <label>Reason<select required name="reason" defaultValue=""><option disabled value="">Choose a reason</option>
          {reasons.map(reason=><option key={reason}>{reason}</option>)}</select></label>
        <label>Additional details (optional)<textarea name="description" maxLength={1000} rows={4}/></label>
        <p className="muted">Your identity stays private from the creator and other listeners.</p>
        <button disabled={busy} className="pill primary">Submit report</button>
        {error && <p role="alert">{error}</p>}
      </form>}
    </dialog>
  </>;
}
