import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { ownedEpisodes, podcastOptions } from "@/lib/episodes";
import { ownedShows, pageNumber, searchTerm, type Query } from "@/lib/catalog";
import { Pagination } from "@/components/catalog/cards";
import { fieldClass } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { StudioEpisodes } from "./list";

export async function ManageEpisodes({ query, podcast }: { query: Query; podcast?: string }) {
  const user = await requireUser("creator");
  const filter = podcast ?? (typeof query.podcast === "string" && query.podcast || undefined);
  const [show] = filter ? await ownedShows({ userId:user.id, id:filter }) : [];
  if (filter && !show) notFound();
  const status = ["draft","published","archived","review"].find(s => query.status === s);
  const q = searchTerm(query.q);
  const page = pageNumber(query.page);
  const sort = query.sort === "published" ? "published" : "created";
  const [items,options] = await Promise.all([
    ownedEpisodes(user.id,{ podcast:filter, q, page, sort, status:status === "review" ? undefined : status, review:status === "review" }),
    podcast ? [] : podcastOptions(user.id),
  ]);
  return <>
    <h1 className="page-title">Episodes</h1>
    <div className="section-heading">
      <h2>{show?.title ?? "All podcasts"}</h2>
      {show && show.status !== "archived" ? <Link className="pill primary" href={`/studio/podcasts/${show.id}/episodes/create`}>Create episode</Link>
        : <Link className="pill outline-button" href="/studio/podcasts">Choose podcast</Link>}
    </div>
    <form className="studio-filters">
      <label>Search episodes<input className={fieldClass} name="q" defaultValue={q} maxLength={100}/></label>
      {!podcast && <label>Podcast<select className={fieldClass} name="podcast" defaultValue={filter ?? ""}>
        <option value="">All podcasts</option>{options.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
      </select></label>}
      <label>Status<select className={fieldClass} name="status" defaultValue={status ?? ""}>
        <option value="">All</option><option value="draft">Draft</option><option value="published">Published</option>
        <option value="archived">Archived</option><option value="review">Needs validation</option>
      </select></label>
      <label>Sort<select className={fieldClass} name="sort" defaultValue={sort}>
        <option value="created">Recently created</option><option value="published">Recently published</option>
      </select></label><Button>Apply</Button>
    </form>
    {items.length ? <StudioEpisodes items={items.slice(0,10)}/> : <p className="empty">No episodes here yet. Choose a podcast to create one or change the filters.</p>}
    <Pagination page={page} more={items.length > 10} query={query}/>
  </>;
}
