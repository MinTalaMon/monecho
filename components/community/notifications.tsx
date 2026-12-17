"use client";

import {Bell,Check,CheckCheck,Trash2} from "lucide-react";
import {usePathname} from "next/navigation";
import Link from "next/link";
import {useEffect,useState} from "react";
import {pollSeconds,type Notice} from "@/lib/community/options";
import {useSnapshot} from "../player/provider";
import {useCommunity,useMutation} from "./provider";

const labels:Record<string,string>={
  moderation:"·",episode:"published",follow:"followed",comment:"commented on",reply:"replied to your comment on",
  hide:"hid your comment on",restore:"restored your comment on",
};
const changed="monecho-inbox";
type Inbox={unread:number;items:Notice[];more:boolean};

function useInbox(page?:number) {
  const client=useCommunity();
  const path=usePathname();
  const [data,setData]=useState<Inbox>();
  const [error,setError]=useState(false);
  useEffect(()=>{
    if(!page && path==="/notifications") return;
    let revision=0;
    async function refresh() {
      if(document.hidden) return;
      const token=++revision;
      try {
        const result=await client.request<Inbox>(page?"?view=inbox&page="+page:"?view=unread");
        if(revision===token){client.unread.set(result.unread);setData(result);setError(false);}
      } catch {if(token===revision) {client.unread.set(null);setError(true);}}
    }
    void refresh();
    const timer=window.setInterval(refresh,pollSeconds*1000);
    document.addEventListener("visibilitychange",refresh);
    window.addEventListener(changed,refresh);
    return ()=>{
      revision++;clearInterval(timer);
      document.removeEventListener("visibilitychange",refresh);
      window.removeEventListener(changed,refresh);
    };
  },[page,client,path]);
  return {data,error};
}

export function NotificationBell() {
  useInbox();
  const unread=useSnapshot(useCommunity().unread);
  const error=unread===null;
  const count=unread ?? 0;
  return <Link href="/notifications" className="notice-bell" aria-label={"Notifications"+(error?", unavailable":", "+count+" unread")}>
    <Bell size={20}/>{(count>0 || error) && <span>{error?"!":count>99?"99+":count}</span>}
  </Link>;
}

export function NotificationList({page}:{page:number}) {
  const {data,error}=useInbox(page);
  const {run,busy,error:failure}=useMutation();
  const refresh=()=>window.dispatchEvent(new Event(changed));
  if(error) return <p role="alert">Could not update notifications. <button className="underline" onClick={refresh}>Retry</button></p>;
  if(!data) return <p role="status">Loading notifications…</p>;
  return <>
    <div className="actions">
      <span className="muted mr-auto">{data.unread} unread</span>
      <button className="pill outline-button" disabled={busy || !data.unread}
        onClick={()=>run({action:"readAll"},refresh)}><CheckCheck size={18}/>Mark all as read</button>
    </div>
    {failure && <p role="alert">{failure}</p>}
    {!data.items.length && <p className="muted py-6">No notifications here.</p>}
    {data.items.map(item=><article key={item.id} className={"inbox-row"+(item.read?"":" unread")}>
      <div className="grow min-w-0">
        <Link href={item.href} onClick={()=>{if(!item.read) void run({action:"read",id:item.id},refresh);}}>
          <strong>{item.actor}</strong> {labels[item.type]} <strong>{item.title}</strong>
        </Link>
        <p className="muted">{item.read?"Read":"Unread"} · {new Date(item.date).toLocaleString()}</p>
      </div>
      {!item.read && <button className="community-button" disabled={busy} aria-label="Mark as read" title="Mark as read"
        onClick={()=>run({action:"read",id:item.id},refresh)}><Check size={18}/></button>}
      <button className="community-button" disabled={busy} aria-label="Delete notification" title="Delete notification"
        onClick={()=>{if(confirm("Delete notification?")) void run({action:"dismiss",id:item.id},refresh);}}><Trash2 size={18}/></button>
    </article>)}
    <nav className="filters mt-5" aria-label="Notification pages">
      {page>1 && <Link href={"?page="+(page-1)}>Previous</Link>}
      {data.more && page<10000 && <Link href={"?page="+(page+1)}>Next</Link>}
    </nav>
  </>;
}
