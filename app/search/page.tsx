import { publishedEpisodes } from "@/lib/episodes";
import { EpisodeList } from "@/components/episodes/list";
import Link from "next/link";
import { categories, publicCreators, publishedShows, pageNumber, searchTerm } from "@/lib/catalog";
import { SectionHeader, PodcastGrid, CreatorCards, CategoryCards, EmptyState, Pagination } from "@/components/catalog/cards";
import { SearchInput } from "@/components/catalog/search-input";

export const metadata = { title: "Search · MonEcho" };
const tabs = ["all", "podcasts", "episodes", "creators"];

export default async function SearchPage(props: PageProps<"/search">) {
  const params = await props.searchParams;
  const q = searchTerm(params.q);
  const page = pageNumber(params.page);
  const tab = tabs.find(key => key === params.tab) ?? "all";
  const suggest = !q && tab === "all";
  const [shows, people, episodes] = await Promise.all([
    !suggest && (tab === "all" || tab === "podcasts") ? publishedShows({ q, page }) : [],
    !suggest && (tab === "all" || tab === "creators") ? publicCreators({ q, page }) : [],
    !suggest && (tab === "all" || tab === "episodes") ? publishedEpisodes({q,page}) : [],
  ]);
  return <>
    <h1 className="page-title">Search</h1>
    <SearchInput query={q} tab={tab}/>
    <nav className="filters" aria-label="Result types">{tabs.map(key =>
      <Link key={key} aria-current={key === tab ? "page" : undefined} className="capitalize" href={`/search?q=${encodeURIComponent(q)}&tab=${key}`}>{key}</Link>)}</nav>
    {suggest && <><SectionHeader title="Browse categories"/><CategoryCards items={await categories()}/></>}
    {shows.length > 0 && <><SectionHeader title="Podcasts"/><PodcastGrid shows={shows.slice(0, 10)}/></>}
    {episodes.length > 0 && <><SectionHeader title="Episodes"/><EpisodeList items={episodes.slice(0,10)}/></>}
    {people.length > 0 && <><SectionHeader title="Creators"/><CreatorCards items={people.slice(0, 10)}/></>}
    {!suggest && !episodes.length && !people.length && !shows.length && <EmptyState>{tab === "episodes" && !q ? "No published episodes yet." : "No matches. Try another title or creator."}</EmptyState>}
    <Pagination page={page} more={shows.length > 10 || people.length > 10 || episodes.length > 10} query={params}/>
  </>;
}
