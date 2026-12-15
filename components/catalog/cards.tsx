import {EngagementControls} from "../community/controls";
import { TrackButton } from "@/components/player/buttons";
import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, ChevronRight, Headphones, Landmark, Languages, BookOpen, GraduationCap, Cpu, BriefcaseBusiness, Newspaper, MicVocal, AudioLines, HeartPulse, Sprout, Drama, type LucideIcon } from "lucide-react";
import type { Topic, Creator, Podcast, Query, PublicCreator } from "@/lib/catalog";

export function SectionHeader({ title, href }: { title: string; href?: string }) {
  return <div className="section-heading"><h2>{title}</h2>
    {href && <Link href={href} aria-label={`See all ${title}`}>See all <ChevronRight size={16}/></Link>}
  </div>;
}

export function PodcastCard({ show }: { show: Podcast }) {
  return <div className="relative min-w-0"><Link className="show-card" href={`/podcasts/${show.slug}`}>
    {show.art && <Image unoptimized src={show.art} alt={show.title + " cover"} width={414} height={414}/>}
    <strong lang="mnw">{show.title}</strong><span>{show.creator}</span>
  </Link>
    {show.latest && <TrackButton track={show.latest} variant="cover"/>}
    <EngagementControls id={show.id} title={show.title} show/>
  </div>;
}

export function PodcastGrid({ shows }: { shows: Podcast[] }) {
  return <div className="show-grid">{shows.map(show => <PodcastCard show={show} key={show.slug}/>)}</div>;
}

function counts(count: number, label: string) {
  return count + " " + label + (count === 1 ? "" : "s");
}

const topicIcons: Record<string,LucideIcon> = {
  "mon-history": Landmark, "mon-culture": Drama, "mon-language": Languages, "mon-literature": BookOpen,
  education: GraduationCap, technology: Cpu, business: BriefcaseBusiness, "news-and-society": Newspaper,
  interviews: MicVocal, storytelling: AudioLines, "health-and-lifestyle": HeartPulse, "personal-development": Sprout,
};

export function CategoryCard({ item, detailed = false }: { item: Topic; detailed?: boolean }) {
  const Icon = topicIcons[item.slug] ?? Headphones;
  return <Link className="topic-card" href={`/categories/${item.slug}`}>
    <span className="topic-icon"><Icon aria-hidden="true" size={22}/></span>
    <span className="flex items-center justify-between gap-2"><strong>{item.name}</strong><ArrowUpRight size={18}/></span>
    {detailed && <span className="muted">{item.description}</span>}
    <span className="muted">{counts(item.shows,"podcast")} · {counts(item.episodes,"episode")}</span>
  </Link>;
}

export function CategoryCards({ items, detailed = false }: { items: Topic[]; detailed?: boolean }) {
  return <div className="category-grid">{items.map(item =>
    <CategoryCard key={item.id} item={item} detailed={detailed}/>)}</div>;
}

export function CreatorAvatar({ creator }: { creator: Creator }) {
  return creator.avatar ? <Image unoptimized referrerPolicy="no-referrer" width={80} height={80} className="avatar" src={creator.avatar} alt={creator.name}/> :
    <span className="avatar" aria-hidden="true">{Array.from(creator.name)[0]}</span>;
}

export function CreatorCard({ item }: { item: PublicCreator }) {
  return <Link className="person-card" href={`/creators/${item.slug}`}>
    <CreatorAvatar creator={item}/>
    <span className="min-w-0"><strong>{item.name}</strong>
      <span className="muted block">@{item.slug} · {counts(item.shows,"podcast")}</span>
      {item.biography && <span className="line-clamp-2 my-1 text-sm">{item.biography}</span>}
      <span className="muted line-clamp-2">Latest · {item.latest}</span>
    </span>
  </Link>;
}

export function CreatorCards({ items }: { items: PublicCreator[] }) {
  return <div className="creator-grid">{items.map(item => <CreatorCard key={item.slug} item={item}/>)}</div>;
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return <div className="empty"><Headphones size={30}/><p>{children}</p><Link href="/explore">Explore podcasts</Link></div>;
}

export function Pagination({ page, more, query, param="page", label="Pagination", anchor="" }: { anchor?: string; page: number; more: boolean; query: Query; param?: string; label?: string }) {
  if (page === 1 && !more) return null;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (typeof value === "string" && ["page", "ep", "thread", "episode", "q", "category", "tab", "sort", "status", "podcast"].includes(key)) params.set(key, value);
  }
  function href(number: number) {
    params.set(param, String(number));
    return "?" + params.toString() + anchor;
  }
  return <nav aria-label={label} className="filters mt-6">
    {page > 1 && <Link href={href(page - 1)}>Previous</Link>}
    <span>Page {page}</span>
    {more && <Link href={href(page + 1)}>Next</Link>}
  </nav>;
}
