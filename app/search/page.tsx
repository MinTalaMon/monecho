import Link from "next/link";
import { categories, publicTopics } from "@/lib/catalog";
import { search, type SearchResult } from "@/lib/search";
import { allowSearch } from "@/lib/search-limit";
import { pageLimit, pageSize, searchSchema, sorts, tabs } from "@/lib/validations/search";
import { SectionHeader, PodcastCard, CreatorCard, CategoryCards, CategoryCard, EmptyState, Pagination } from "@/components/catalog/cards";
import { SearchInput } from "@/components/catalog/search-input";
import { EpisodeList } from "@/components/episodes/list";

export const metadata = { title: "Search · MonEcho" };

function Result({hit}:{hit:SearchResult}) {
  switch(hit.kind) {
    case "podcasts": return <PodcastCard show={hit.item}/>;
    case "episodes": return <EpisodeList items={[hit.item]}/>;
    case "creators": return <CreatorCard item={hit.item}/>;
    case "categories": return <CategoryCard item={hit.item} detailed/>;
  }
}

export default async function SearchPage(props: PageProps<"/search">) {
  const parsed = searchSchema.safeParse(await props.searchParams);
  if (!parsed.success || !allowSearch()) return <>
    <h1 className="page-title">Search</h1><SearchInput/>
    <p className="feedback-error" role="alert">{parsed.success ? "Too many searches. Try again in a minute." :
      "Check your filters and use up to 100 characters in your search."}</p>
  </>;
  const {q,tab,category,page} = parsed.data;
  const dated = tab!=="creators" && tab!=="categories";
  const orders = sorts.filter(key=>dated || key==="alphabetical" || key==="relevance");
  const sort = orders.includes(parsed.data.sort) ? parsed.data.sort : "relevance";
  const browse = !q && tab==="all" && !category && sort==="relevance";
  const [browseTopics,options,hits] = await Promise.all([
    browse ? publicTopics() : [],
    browse ? [] : categories(),
    browse ? null : search({...parsed.data,sort}),
  ]);
  const formKey = JSON.stringify([q,category,sort,tab]);
  const topics = browse ? browseTopics : options;
  const more = !!hits && page<pageLimit && page*pageSize<hits.total;
  const grid = {all:"mixed-results",podcasts:"show-grid",episodes:"",creators:"creator-grid",categories:"category-grid"};
  return <>
    <h1 className="page-title">Search</h1>
    <SearchInput key={"query:"+formKey} query={q} tab={tab}/>
    <nav className="filters result-tabs" aria-label="Result types">{tabs.map(key =>
      <Link key={key} aria-current={key===tab ? "page" : undefined} className="capitalize" prefetch={false}
        href={"/search?"+new URLSearchParams({q,tab:key,category,sort:
          (key==="creators" || key==="categories") && sort!=="alphabetical" ? "relevance" : sort})}>{key}</Link>)}</nav>
    <div className="search-filter" key={"options:"+formKey}>
      <label>Category<select form="catalog-search" name="category" defaultValue={category}>
        <option value="">All categories</option>
        {topics.map(item=><option key={item.id} value={item.slug}>{item.name}</option>)}
      </select></label>
      <label>Sort by<select form="catalog-search" name="sort" defaultValue={sort}>
        {orders.map(key=><option key={key} value={key}>{key[0].toUpperCase()+key.slice(1)}</option>)}
      </select></label>
      <button form="catalog-search" className="pill primary">Apply</button>
    </div>
    {!hits ? <><SectionHeader title="Browse categories"/><CategoryCards items={browseTopics}/></> :
      hits.results.length ? <>
        <p className="muted my-4" role="status">{hits.total} {hits.total===1 ? "result" : "results"}{q && <> for “{q}”</>}</p>
        <div className={grid[tab]}>{hits.results.map(hit=>
          <Result key={hit.kind+hit.item.id} hit={hit}/>)}</div>
      </> : <EmptyState>{page>1 ? "No more results." : tab==="episodes" && !q ? "No published episodes yet." :
        "No matches. Try another title or creator."}</EmptyState>}
    <Pagination page={page} more={more} query={{q,tab,category,sort}}/>
  </>;
}
