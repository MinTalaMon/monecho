import Form from "next/form";
import {z} from "zod";
import {requireUser} from "@/lib/session";
import {pageNumber} from "@/lib/catalog";
import {studioComments} from "@/lib/community/comments";
import {commentOptions} from "@/lib/community/library";
import {CommentCard} from "@/components/community/comments";
import {Pagination} from "@/components/catalog/cards";

export default async function StudioCommentsPage(props:PageProps<"/studio/comments">) {
  const user=await requireUser("creator");
  const query=await props.searchParams;
  const page=Math.min(10000,pageNumber(query.page));
  const podcast=z.uuid().safeParse(query.podcast).data;
  const episode=z.uuid().safeParse(query.episode).data;
  const [options,items]=await Promise.all([commentOptions(user.id,podcast,episode),studioComments(user.id,page,podcast,episode)]);
  const shows=new Map(options.map(option=>[option.podcast,option.show]));
  return <>
    <h1 className="page-title">Manage comments</h1>
    <Form className="search-filter" action="/studio/comments" key={JSON.stringify([podcast,episode])}>
      <label>Podcast<select name="podcast" defaultValue={podcast}>
        <option value="">All podcasts</option>
        {[...shows].map(([id,title])=><option key={id} value={id}>{title}</option>)}
      </select></label>
      <label>Episode<select name="episode" defaultValue={episode}>
        <option value="">All episodes</option>
        {options.map(item=><option value={item.id} key={item.id}>{item.title}</option>)}
      </select></label>
      <button className="pill primary">Apply</button>
    </Form>
    {items.length ? items.slice(0,10).map(item=><CommentCard studio key={item.id} item={item}/>) :
      <p className="muted">No comments on the selected published episodes.</p>}
    <Pagination query={{podcast,episode}} page={page} more={items.length>10 && page<10000}/>
  </>;
}
