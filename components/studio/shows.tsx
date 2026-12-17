import Image from "next/image";
import Link from "next/link";
import { Mic2 } from "lucide-react";
import type { Podcast } from "@/lib/catalog";
import { StatusActions } from "./status-actions";

export function StudioShows({ shows, detail = false }: { shows: Podcast[]; detail?: boolean }) {
  return <div className="studio-list">{shows.map(show => {
    const href = `/studio/podcasts/${show.id}`;
    return <article key={show.id}>
      {show.art ? <Image src={show.art} width={140} height={140} unoptimized alt={show.title + " cover"}/> :
        <div className="cover-placeholder"><Mic2 size={32}/><span>No cover</span></div>}
      <div className="min-w-0">
        <div className="muted"><strong className="capitalize">{show.status}</strong>{show.restricted && " · Restricted by moderation"} · Updated {show.updated.toLocaleDateString("en-GB", { dateStyle: "medium" })}</div>
        <h2 lang="mnw"><Link href={href}>{show.title}</Link></h2>
        <p className="muted">{show.categories.map(item => item.name).join(", ") || "Uncategorized"} · Mon</p>
        {show.status==="published" && <p className="muted">{show.followers} followers</p>}
        {detail && <p className="my-4 whitespace-pre-wrap">{show.description || "Add a description before publishing."}</p>}
        <div className="actions">
          {show.status !== "archived" && <Link className="pill outline-button" href={href + "/edit"}>Edit</Link>}
          <Link className="pill outline-button" href={href + "/episodes"}>Episodes</Link>
          {detail && show.status !== "archived" && <Link className="pill outline-button" href={href + "/episodes/create"}>Create episode</Link>}
          <StatusActions id={show.id} status={show.status}/>
          {show.status === "published" && !show.restricted && <Link className="underline" href={`/podcasts/${show.slug}`}>View public page</Link>}
        </div>
      </div>
    </article>;
  })}</div>;
}
