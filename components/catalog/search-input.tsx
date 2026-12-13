"use client";

import { Search, X } from "lucide-react";
import Link from "next/link";
import Form from "next/form";
import { useEffect, useState } from "react";

const storageKey = "monecho:recent";
function readRecent(): string[] {
  const saved = JSON.parse(sessionStorage.getItem(storageKey) || "[]");
  return Array.isArray(saved) ? saved.filter(item => typeof item === "string").slice(0, 5) : [];
}

export function SearchInput({ query, tab }: { query: string; tab: string }) {
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    try {
      const previous = readRecent();
      if (query) sessionStorage.setItem(storageKey, JSON.stringify([query, ...previous.filter(item => item !== query)].slice(0, 5)));
      else queueMicrotask(() => setRecent(previous));
    } catch { /* Searches still work when browser storage is blocked. */ }
  }, [query]);

  return <>
    <Form role="search" className="query-box" action="/search">
      <button aria-label="Submit search"><Search size={21}/></button>
      <input type="hidden" name="tab" value={tab}/>
      <input key={query} name="q" defaultValue={query} maxLength={100} placeholder="Search podcasts, episodes and creators…" aria-label="Search shows and creators"/>
      <Link href="/search" aria-label="Clear search"><X size={20}/></Link>
    </Form>
    {!query && recent.length > 0 && <>
      <div className="section-heading"><h2>Recent searches</h2><button onClick={() => {
        setRecent([]);
        try { sessionStorage.removeItem(storageKey); } catch { /* Storage may be disabled. */ }
      }}>Clear recent</button></div>
      <div className="filters">{recent.map(term => <Link key={term} href={`/search?q=${encodeURIComponent(term)}`}>{term}</Link>)}</div>
    </>}
  </>;
}
