import {EngagementControls} from "../community/controls";
import { TrackButton, TrackProgress } from "@/components/player/buttons";
import { trackOf } from "@/lib/listening";
import Image from "next/image";
import Link from "next/link";
import { AudioLines } from "lucide-react";
import type { Episode } from "@/lib/episodes";
import { EpisodeActions } from "./actions";
import { AudioPreview } from "./preview";

function date(value: Date) { return value.toLocaleDateString("en-GB", { dateStyle: "medium" }); }

export function EpisodeInfo({ item }: { item: Episode }) {
  const duration = item.seconds ? Math.floor(item.seconds / 60) + ":" + String(item.seconds % 60).padStart(2,"0") : "";
  return <span className="muted">{[item.season && "Season " + item.season, item.number && "Episode " + item.number,
    item.published && date(item.published),duration].filter(Boolean).join(" · ")}</span>;
}

export function EpisodeList({ items }: { items: Episode[] }) {
  return items.map(item => <article key={item.id} className="episode-row"><Link className="episode-content" href={"/episodes/" + item.id}>
    {item.art && <Image src={item.art} alt={item.title + " artwork"} unoptimized width={88} height={88}/>}
    <div>
      <span>{item.podcast} · {item.creator}</span>
      <strong lang="mnw">{item.title}</strong>
      <p lang="mnw" className="line-clamp-2 text-sm">{item.description}</p>
      <EpisodeInfo item={item}/>
      <TrackProgress track={trackOf(item)}/>
    </div></Link>
    <div className="row-tools">
      <TrackButton track={trackOf(item)}/>
      <EngagementControls id={item.id} title={item.title}/>
    </div>
  </article>);
}

export function StudioEpisodes({ items, detail = false }: { items: Episode[]; detail?: boolean }) {
  return <div className="studio-list">{items.map(item => {
    const path = "/studio/episodes/" + item.id;
    return <article key={item.id}>
      {item.art ? <Image src={item.art} alt={item.title + " artwork"} unoptimized width={140} height={140}/> :
        <div className="cover-placeholder"><AudioLines size={32}/>No artwork</div>}
      <div className="min-w-0">
        <Link className="underline" href={`/studio/podcasts/${item.podcastId}/episodes`}>{item.podcast}</Link>
        <h2 lang="mnw"><Link href={path}>{item.title}</Link></h2>
        <EpisodeInfo item={item}/>
        <p className="muted"><strong className="capitalize">{item.status}</strong>{item.restricted && " · Restricted by moderation"} · Audio {item.audio} · Updated {date(item.updated)}</p>
        {item.status==="published" && item.parent==="published" && !item.restricted && <Link className="muted underline" href={"/studio/comments?episode="+item.id}>
          {item.likes} likes · {item.comments} comments</Link>}
        {item.parent !== "published" && <p className="muted">Podcast {item.parent} · Hidden from listeners</p>}
        {detail && <>
          <p lang="mnw" className="my-3 whitespace-pre-wrap">{item.description}</p>
          {item.audio === "ready" && <>
            <p className="muted">MP3 · {item.bitrate} kbps · {item.bytes?.toLocaleString()} bytes</p>
            <AudioPreview id={item.id} title={item.title}/>
          </>}
        </>}
        <div className="actions">
          {item.status !== "archived" && item.parent !== "archived" && <Link className="pill outline-button" href={path+"/edit"}>Edit episode</Link>}
          <EpisodeActions id={item.id} status={item.status}/>
          {item.status === "published" && item.parent === "published" && !item.restricted && <Link className="underline" href={"/episodes/" + item.id}>Public episode</Link>}
        </div>
      </div>
    </article>;
  })}</div>;
}
