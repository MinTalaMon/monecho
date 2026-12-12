import Link from "next/link";
import { requireUser } from "@/lib/session";
import { ownedShows, pageNumber, searchTerm } from "@/lib/catalog";
import { StudioShows } from "@/components/studio/shows";
import { Button } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/field";
import { Pagination } from "@/components/catalog/cards";

export default async function MyPodcasts(props: PageProps<"/studio/podcasts">) {
  const user = await requireUser("creator");
  const query = await props.searchParams;
  const page = pageNumber(query.page);
  const q = searchTerm(query.q);
  const status = ["draft", "published", "archived"].find(value => value === query.status);
  const oldest = query.sort === "oldest";
  const shows = await ownedShows({ userId: user.id, status, oldest }, { q, page });
  return <>
    <h1 className="page-title">My podcasts</h1>
    <form className="studio-filters">
      <label>Search podcasts<input name="q" defaultValue={q} maxLength={100} className={fieldClass}/></label>
      <label>Status<select name="status" defaultValue={status ?? ""} className={fieldClass}>
        <option value="">All</option><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option>
      </select></label>
      <label>Sort<select name="sort" defaultValue={oldest ? "oldest" : "recent"} className={fieldClass}>
        <option value="recent">Recently updated</option><option value="oldest">Oldest update</option>
      </select></label>
      <Button>Apply</Button>
    </form>
    {shows.length ? <StudioShows shows={shows.slice(0, 10)}/> : <div className="empty">
      <p>{q || status || page > 1 ? "No podcasts match these filters." : "Your first podcast starts here."}</p>
      <Link href={q || status || page > 1 ? "/studio/podcasts" : "/studio/podcasts/create"}>{q || status || page > 1 ? "Clear filters" : "Create podcast"}</Link>
    </div>}
    <Pagination page={page} more={shows.length > 10} query={query}/>
  </>;
}
