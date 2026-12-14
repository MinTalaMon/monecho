"use client";

import { Search, X, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import Form from "next/form";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { Suggestion } from "@/lib/validations/search";
import { suggestionMinimum } from "@/lib/search-options";

const storageKey = "monecho:recent";
const kinds = {podcasts:"Podcast",episodes:"Episode",creators:"Creator",categories:"Category"};

function saveRecent(items: string[]) {
  try {
    if (items.length) localStorage.setItem(storageKey,JSON.stringify(items));
    else localStorage.removeItem(storageKey);
  } catch { /* Storage is optional. */ }
}

function readRecent(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return Array.isArray(saved) ? saved.filter(item=>typeof item==="string" && item.length<=100 && !/\p{Cs}/u.test(item)).slice(0,6) : [];
  } catch { return []; }
}

function RecentSearches({ query }: {query:string}) {
  const [recent,setRecent] = useState<string[]>([]);
  useEffect(()=>{
    const items=readRecent();
    if (query) saveRecent([query,...items.filter(x=>x.toLowerCase()!==query.toLowerCase())].slice(0,6));
    else queueMicrotask(()=>setRecent(items));
  },[query]);
  function update(items:string[]) { setRecent(items); saveRecent(items); }
  if (query || !recent.length) return null;
  return <>
    <div className="section-heading"><h2>Recent searches</h2>
      <button onClick={()=>update([])}>Clear recent</button></div>
    <ul className="recent-terms">{recent.map(item=><li key={item}>
      <Link href={"/search?q="+encodeURIComponent(item)}>{item}</Link>
      <button aria-label={"Remove "+item} onClick={()=>update(recent.filter(x=>x!==item))}><X size={16}/></button>
    </li>)}</ul>
  </>;
}

type Props = { query?:string; tab?:string; header?:boolean };
export function SearchInput({query="", tab, header}:Props) {
  const id=useId();
  const router=useRouter();
  const input=useRef<HTMLInputElement>(null);
  const [value,setValue]=useState(query);
  const [focused,setFocused]=useState(false);
  const [items,setItems]=useState<Suggestion[]>([]);
  const [active,setActive]=useState(-1);
  const [message,setMessage]=useState("");
  const open=focused && items.length>0;
  const selected=active>=0 && open ? id+"-"+active : undefined;
  function close() {
    setFocused(false);
    setItems([]);
    setActive(-1);
    setMessage("");
  }
  function choose(item:Suggestion) {
    close();
    router.push(item.href);
  }
  useEffect(()=>{
    if (!focused) return;
    const q=value.normalize().trim();
    if (Array.from(q).length<suggestionMinimum) return;
    const request=new AbortController();
    const timer=setTimeout(async()=>{
      try {
        const response=await fetch("/api/search/suggestions?q="+encodeURIComponent(q),{signal:request.signal,cache:"no-store"});
        if (!response.ok) throw new Error();
        const result=await response.json();
        if (!request.signal.aborted) setItems(result.items);
      } catch {
        if (!request.signal.aborted) setMessage("Suggestions unavailable. Press Enter to search.");
      }
    },300);
    return ()=>{clearTimeout(timer); request.abort();};
  },[value,focused]);
  useEffect(()=>{ if (selected) document.getElementById(selected)?.scrollIntoView({block:"nearest"}); },[selected]);

  return <>
    <Form id={header ? undefined : "catalog-search"} role="search" aria-label={header ? "Quick search" : "Search results"}
      className={header ? "header-search" : "query-box"} action="/search" onSubmit={close}>
      <button aria-label={header ? "Search catalog" : "Submit search"}><Search size={20}/></button>
      {tab && <input type="hidden" name="tab" value={tab}/>}
      <input ref={input} name="q" value={value} maxLength={100} autoComplete="off" enterKeyHint="search"
        placeholder="Search MonEcho…" aria-label={header ? "Search catalog" : "Search shows and creators"}
        role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={open ? id : undefined}
        aria-activedescendant={selected} onFocus={()=>setFocused(true)} onBlur={close}
        onChange={event=>{setValue(event.target.value);setFocused(true);setItems([]);setActive(-1);setMessage("");}}
        onKeyDown={event=>{
          if (event.nativeEvent.isComposing) return;
          if (event.key==="Escape") {event.preventDefault();close();}
          if (!open) return;
          if (event.key==="ArrowDown" || event.key==="ArrowUp") {
            event.preventDefault();
            setActive(event.key==="ArrowDown" ? (active+1)%items.length : active<=0 ? items.length-1 : active-1);
          }
          if (event.key==="Enter" && selected) {event.preventDefault();choose(items[active]);}
        }}/>
      {!header && <Link href="/search" aria-label="Clear search" onClick={()=>{
        close();setValue("");input.current?.focus();
      }}><X size={20}/></Link>}
      {open && <ul id={id} role="listbox" aria-label="Search suggestions" className="suggestions">
        {items.map((item,i)=><li key={item.href} id={id+"-"+i} role="option" aria-selected={active===i}
          onMouseDown={event=>event.preventDefault()} onClick={()=>choose(item)}>
          <span className="muted">{kinds[item.kind]}</span><strong className="truncate">{item.label}</strong>
          <ArrowUpRight size={16}/>
        </li>)}
      </ul>}
      {message && <p className="suggestions p-3" role="status">{message}</p>}
    </Form>
    {!header && <RecentSearches query={query}/>}
  </>;
}
