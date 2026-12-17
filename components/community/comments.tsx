"use client";

import {useRef,useState} from "react";
import Link from "next/link";
import Image from "next/image";
import {useRouter} from "next/navigation";
import {EyeOff,Eye,Reply,Trash2,Pencil} from "lucide-react";
import {commentLimit} from "@/lib/community/options";
import type {CommentItem} from "@/lib/community/comments";
import {useMutation} from "./provider";
import {ReportButton} from "./controls";

export function Composer({episode,item,edit=false,close}:{episode:string;item?:CommentItem;edit?:boolean;close?:()=>void}) {
  const {run,busy,error,client}=useMutation();
  const router=useRouter();
  const token=useRef("");
  const [value,setValue]=useState(edit?item?.content ?? "":"");
  const [sent,setSent]=useState(false);
  if(client.scope==="guest") return <Link className="pill outline-button" href="/login">Log in to comment</Link>;
  const label=edit?"Edit comment":item?"Write a reply":"Write a comment";
  return <form method="post" className="community-form" onSubmit={event=>{
    event.preventDefault();
    token.current ||= crypto.randomUUID();
    void run(edit && item ? {action:"editComment",id:item.id,content:value} :
      {action:"comment",id:episode,parent:item?.id,content:value,requestId:token.current},()=>{
        token.current="";setValue("");setSent(true);close?.();router.refresh();
      });
  }}>
    <label>{label}<textarea rows={item?2:3} required value={value} maxLength={commentLimit}
      disabled={busy} placeholder="Share your thoughts…" onChange={e=>{setValue(e.target.value);setSent(false);token.current="";}}/></label>
    <div className="flex flex-wrap items-center gap-3">
      <small className="muted mr-auto">{value.length} / {commentLimit}</small>
      {close && <button type="button" disabled={busy} onClick={close}>Cancel</button>}
      <button className="pill primary" disabled={!value.trim() || busy}>{edit?"Save changes":item?"Post reply":"Post comment"}</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {sent && <p role="status">Comment posted.</p>}
  </form>;
}

export function CommentCard({item,studio=false}:{item:CommentItem;studio?:boolean}) {
  const {run,busy,error,authenticated}=useMutation();
  const [mode,setMode]=useState<"edit"|"reply"|null>(null);
  if(item.status==="removed") return <p className="muted py-3">This comment was removed by a moderator.</p>;
  if(item.status==="deleted") return <p className="muted py-3">This comment was deleted.</p>;
  return <article className="comment-card">
    {studio && <div className="flex flex-wrap gap-3 text-sm">
      <Link className="underline" href={"/studio/comments?podcast="+item.show}>{item.podcast}</Link>
      <Link className="underline" href={"/studio/comments?episode="+item.episode}>{item.title}</Link>
      <Link className="underline" href={"/episodes/"+item.episode+"#comments"}>View discussion</Link>
    </div>}
    <div className="flex flex-wrap items-center gap-2">
      {item.avatar ? <Image unoptimized referrerPolicy="no-referrer" className="avatar" width={34} height={34} src={item.avatar} alt=""/> :
        <span className="avatar" aria-hidden>{item.name?.[0]}</span>}
      <strong>{item.name}</strong>
      <time className="muted" dateTime={item.date.toISOString()}>{item.date.toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"UTC"})} UTC</time>
      {item.edited && <small>Edited</small>}{item.restorable && <strong>Hidden</strong>}
    </div>
    <p lang="mnw" className="whitespace-pre-wrap">{item.content}</p>
    <div className="community-actions">
      {item.canReply && <button className="community-button" onClick={()=>authenticated() && setMode("reply")}><Reply size={16}/>Reply</button>}
      {item.mine && <>
        <button className="community-button" onClick={()=>setMode("edit")}><Pencil size={16}/>Edit</button>
        <button className="community-button" disabled={busy} onClick={()=>{
          if(confirm("Delete your comment? Replies will remain.")) void run({action:"deleteComment",id:item.id});
        }}><Trash2 size={16}/>Delete</button>
      </>}
      {studio && <button className="community-button" disabled={busy} onClick={()=>{
        if(item.restorable || confirm("Hide this comment and its replies from listeners?"))
          void run({action:item.restorable?"restore":"hide",id:item.id});
      }}>{item.restorable?<><Eye size={16}/>Restore</>:<><EyeOff size={16}/>Hide</>}</button>}
      <ReportButton target="comment" id={item.id}/>
    </div>
    {mode && <Composer key={mode} item={item} episode={item.episode} edit={mode==="edit"} close={()=>setMode(null)}/>}
    {error && <p role="alert">{error}</p>}
  </article>;
}
