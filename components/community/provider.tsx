"use client";

import {createContext,useContext,useEffect,useState,type ReactNode} from "react";
import {useRouter} from "next/navigation";
import type {Command} from "@/lib/community/schema";
import type {Engagement} from "@/lib/community/options";
import {Snapshot} from "../player/history";
import {useSnapshot} from "../player/provider";

export class Community {
  scope:string;
  unread=new Snapshot<number|null>(0);
  status=new Snapshot(new Map<string,Engagement|null>());
  private subscribers=new Map<string,number>();
  private waiting=new Set<string>();
  private versions=new Map<string,number>();
  private generation=0;
  private timer?:number;
  constructor(scope:string) { this.scope=scope; }

  async request<T>(query:string,body?:Command):Promise<T> {
    const response=await fetch("/api/community"+query,{
      method:body?"POST":"GET",cache:"no-store",
      headers:{"x-listener":this.scope,"Content-Type":"application/json"},
      body:body?JSON.stringify(body):undefined,
    });
    const result=await response.json();
    if(!response.ok) throw new Error(result.error || "Request failed. Please retry.");
    return result;
  }

  subscribe(key:string) {
    this.subscribers.set(key,(this.subscribers.get(key) ?? 0)+1);
    this.observe(key);
    return ()=>{
      const remaining=(this.subscribers.get(key) ?? 1)-1;
      if(remaining) {this.subscribers.set(key,remaining);return;}
      this.subscribers.delete(key);
      this.versions.delete(key);
      this.waiting.delete(key);
      const values=new Map(this.status.read());
      if(values.delete(key)) this.status.set(values);
    };
  }

  observe(key:string) {
    this.waiting.add(key);
    if(!this.timer) this.timer=window.setTimeout(()=>this.flush(),20);
  }

  private async flush() {
    this.timer=undefined;
    const keys=[...this.waiting].slice(0,80);
    if(!keys.length) return;
    const params=new URLSearchParams({view:"status"});
    const versions=keys.map(key=>{
      const [kind,id]=key.split(":");
      params.append(kind,id);
      this.waiting.delete(key);
      const version=++this.generation;
      this.versions.set(key,version);
      return version;
    });
    if(this.waiting.size) this.timer=window.setTimeout(()=>this.flush(),20);
    const values=new Map<string,Engagement>();
    try {
      const result=await this.request<{shows:Engagement[];episodes:Engagement[]}>("?"+params);
      for(const item of result.shows) values.set("show:"+item.id,item);
      for(const item of result.episodes) values.set("episode:"+item.id,item);
    } catch { /* Missing or failed entries offer an explicit retry. */ }
    const next=new Map(this.status.read());
    keys.forEach((key,i)=>{
      if(this.versions.get(key)===versions[i]) next.set(key,values.get(key) ?? null);
    });
    this.status.set(next);
  }

  apply(key:string,action:"follow"|"like"|"save",active:boolean) {
    const next=new Map(this.status.read());
    const item=next.get(key);
    if(item) {
      next.set(key,action==="save"?{...item,saved:active}:
        {...item,active,count:Math.max(0,item.count+Number(active)-Number(item.active))});
      this.status.set(next);
    }
    if(this.subscribers.has(key)) this.observe(key);
  }
}

const Context=createContext<Community|null>(null);
export function CommunityProvider({scope,children}:{scope:string;children:ReactNode}) {
  const [community]=useState(()=>new Community(scope));
  return <Context.Provider value={community}>{children}</Context.Provider>;
}
export function useCommunity() {
  const value=useContext(Context);
  if(!value) throw new Error("Missing CommunityProvider");
  return value;
}
export function useEngagement(key:string) {
  const client=useCommunity();
  const values=useSnapshot(client.status);
  useEffect(()=>client.subscribe(key),[client,key]);
  return values.get(key);
}

export function useMutation() {
  const client=useCommunity();
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  function authenticated() {
    if(client.scope!=="guest") return true;
    document.querySelectorAll<HTMLDialogElement>("dialog[open]").forEach(dialog=>dialog.close());
    router.push("/login");
    return false;
  }
  async function run(command:Command,done?:(result:{id?:string})=>void) {
    if(busy || !authenticated()) return;
    setBusy(true);setError("");
    try {
      const result=await client.request<{id?:string}>("",command);
      if(done) done(result);
      else router.refresh();
    } catch(reason) {
      setError(reason instanceof Error?reason.message:"Check your connection and try again.");
    } finally {setBusy(false);}
  }
  return {busy,error,run,authenticated,client,setError};
}
