import Link from "next/link";
import { notFound } from "next/navigation";
import { EpisodeList } from "../episodes/list";
import { publicTopics, publishedShows, pageNumber, type Query } from "@/lib/catalog";
import { pageLimit, pageSize } from "@/lib/validations/search";
import { activity } from "@/lib/discovery";
import { publishedEpisodes } from "@/lib/episodes";
import { FeaturedPodcast } from "./featured";
import { CreatorCards, SectionHeader, PodcastGrid, Pagination } from "./cards";

const orders = ["newest","oldest","alphabetical"];

export async function Browse({slug,query}:{slug?:string;query:Query}) {
  const topics = await publicTopics();
  const selected = topics.find(item=>item.slug===(slug ?? query.category));
  if ((slug || query.category) && !selected) notFound();
  const category = selected?.slug;
  const sort = orders.find(key=>query.sort===key) ?? "newest";
  const page = Math.min(pageNumber(query.page),pageLimit);
  const ep = Math.min(pageNumber(query.ep),pageLimit);
  const first = page===1 && ep===1;
  const [shows,episodes,featured,trends] = await Promise.all([
    publishedShows({category,sort,page,limit:pageSize}),
    publishedEpisodes({category,sort,page:ep,limit:pageSize}),
    first ? publishedShows({category,featured:true,limit:3}) : [],
    first && !slug ? activity(category) : null,
  ]);
  const params = {category:slug ? undefined : category,sort,page:String(page),ep:String(ep)};
  const podcastLabel = sort==="newest" ? "Recently published" : "Podcasts";
  return <>
    <h1 className="page-title">{slug ? selected?.name : "Explore"}</h1>
    {selected && <p className="muted mb-4">{selected.description} · {selected.shows} podcasts · {selected.episodes} episodes</p>}
    {!slug && <nav className="filters" aria-label="Category filter">
      <Link href={"/explore?sort="+sort} aria-current={!selected ? "page" : undefined}>All</Link>
      {topics.map(item=><Link key={item.id} href={`/explore?category=${item.slug}&sort=${sort}`}
        aria-current={selected===item ? "page" : undefined}>{item.name}</Link>)}
    </nav>}
    <nav className="filters sort-links" aria-label="Sort podcasts and episodes">
      <span className="muted">Sort by</span>
      {orders.map(key=><Link className="capitalize" key={key} aria-current={key===sort ? "page" : undefined}
        href={`?sort=${key}${params.category ? "&category="+params.category : ""}`}>{key}</Link>)}
    </nav>
    {!!featured.length && <FeaturedPodcast key={category} shows={featured.slice(0,3)}/>}
    {!!trends?.shows.length && <><SectionHeader title="Trending podcasts"/><PodcastGrid shows={trends.shows}/></>}
    {!!trends?.tracks.length && <><SectionHeader title="Trending episodes"/><EpisodeList items={trends.tracks}/></>}
    <SectionHeader title={podcastLabel}/>
    {shows.length ? <PodcastGrid shows={shows.slice(0,pageSize)}/> :
      <p className="muted">{page===1 ? "No published podcasts here yet." : "No more podcasts."}</p>}
    <Pagination label="Podcast pages" page={page} more={page<pageLimit && shows.length>pageSize} query={params}/>
    <SectionHeader title={sort==="newest" ? "Latest episodes" : "Episodes"}/>
    {episodes.length ? <EpisodeList items={episodes.slice(0,pageSize)}/> :
      <p className="muted">{ep===1 ? "No published episodes yet." : "No more episodes."}</p>}
    <Pagination param="ep" label="Episode pages" page={ep} more={ep<pageLimit && episodes.length>pageSize} query={params}/>
    {!!trends?.people.length && <><SectionHeader title={trends.popular ? "Popular creators" : "Creators"}
      href={"/search?tab=creators"+(category ? "&category="+category : "")}/><CreatorCards items={trends.people}/></>}
    <Link className="pill outline-button mt-5" href="/categories">Browse categories</Link>
  </>;
}
