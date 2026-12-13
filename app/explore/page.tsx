import { publishedEpisodes } from "@/lib/episodes";
import { EpisodeList } from "@/components/episodes/list";
import Link from "next/link";
import { categories, publishedShows, publicCreators, pageNumber } from "@/lib/catalog";
import { SectionHeader, PodcastGrid, CreatorCards, Pagination } from "@/components/catalog/cards";
import { FeaturedPodcast } from "@/components/catalog/featured";

export const metadata = { title: "Explore · MonEcho" };

export default async function Explore(props: PageProps<"/explore">) {
  const query = await props.searchParams;
  const page = pageNumber(query.page);
  const topics = await categories();
  const selected = topics.find(item => item.slug === query.category);
  const [shows, people, episodes] = await Promise.all([
    publishedShows({ category: selected?.slug, page }),
    selected || page > 1 ? [] : publicCreators(),
    page > 1 ? [] : publishedEpisodes({category:selected?.slug}),
  ]);
  return <>
    <h1 className="page-title">Explore</h1>
    <nav className="filters" aria-label="Category filter">
      <Link href="/explore" aria-current={!selected ? "page" : undefined}>All</Link>
      {topics.map(item => <Link key={item.id} href={`/explore?category=${item.slug}`} aria-current={selected === item ? "page" : undefined}>{item.name}</Link>)}
    </nav>
    {!selected && page === 1 && shows.length > 0 && <FeaturedPodcast shows={shows.slice(0, 3)}/>}
    <SectionHeader title={selected?.name ?? "Recently published"}/>
    {shows.length ? <PodcastGrid shows={shows.slice(0, 10)}/> : <p className="muted">No published podcasts here yet.</p>}
    <Pagination page={page} more={shows.length > 10} query={query}/>
    {page === 1 && <><SectionHeader title="Latest episodes" href={selected ? undefined : "/search?tab=episodes"}/>
      {episodes.length ? <EpisodeList items={episodes.slice(0,5)}/> : <p className="muted">No published episodes yet.</p>}</>}
    {people.length > 0 && <><SectionHeader title="Creators" href="/search?tab=creators"/><CreatorCards items={people.slice(0, 6)}/></>}
  </>;
}
