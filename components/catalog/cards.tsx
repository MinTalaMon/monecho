import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, ChevronRight, Headphones } from "lucide-react";
import type { Category, Creator, Podcast, Query } from "@/lib/catalog";

export function SectionHeader({ title, href }: { title: string; href?: string }) {
  return <div className="section-heading"><h2>{title}</h2>
    {href && <Link href={href} aria-label={`See all ${title}`}>See all <ChevronRight size={16}/></Link>}
  </div>;
}

export function PodcastCard({ show }: { show: Podcast }) {
  return <Link className="show-card" href={`/podcasts/${show.slug}`}>
    {show.art && <Image unoptimized src={show.art} alt={show.title + " cover"} width={414} height={414}/>}
    <strong lang="mnw">{show.title}</strong><span>{show.creator}</span>
  </Link>;
}

export function PodcastGrid({ shows }: { shows: Podcast[] }) {
  return <div className="show-grid">{shows.map(show => <PodcastCard show={show} key={show.slug}/>)}</div>;
}

export function CategoryCards({ items }: { items: Category[] }) {
  return <div className="category-grid">{items.map(category =>
    <Link key={category.id} href={`/categories/${category.slug}`}>{category.name}<ArrowUpRight size={18}/></Link>)}</div>;
}

export function CreatorAvatar({ creator }: { creator: Creator }) {
  return creator.avatar ? <Image unoptimized referrerPolicy="no-referrer" width={80} height={80} className="avatar" src={creator.avatar} alt={creator.name}/> :
    <span className="avatar" aria-hidden="true">{Array.from(creator.name)[0]}</span>;
}

export function CreatorCards({ items }: { items: Creator[] }) {
  return <div className="creator-grid">{items.map(item =>
    <Link key={item.slug} href={`/creators/${item.slug}`}><CreatorAvatar creator={item}/>{item.name}</Link>)}</div>;
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return <div className="empty"><Headphones size={30}/><p>{children}</p><Link href="/explore">Explore podcasts</Link></div>;
}

export function Pagination({ page, more, query }: { page: number; more: boolean; query: Query }) {
  if (page === 1 && !more) return null;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (typeof value === "string" && ["q", "category", "tab", "sort", "status", "podcast"].includes(key)) params.set(key, value);
  }
  function href(number: number) {
    params.set("page", String(number));
    return "?" + params.toString();
  }
  return <nav aria-label="Pagination" className="filters mt-6">
    {page > 1 && <Link href={href(page - 1)}>Previous</Link>}
    <span>Page {page}</span>
    {more && <Link href={href(page + 1)}>Next</Link>}
  </nav>;
}
