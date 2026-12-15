import Link from "next/link";
import {MessageCircle} from "lucide-react";
import {z} from "zod";
import {currentUser} from "@/lib/session";
import {pageNumber,type Query} from "@/lib/catalog";
import {discussion} from "@/lib/community/comments";
import {CommentCard,Composer} from "./comments";
import {Pagination} from "../catalog/cards";

export async function Discussion({episode,query}:{episode:string;query:Query}) {
  const user=await currentUser();
  const page=Math.min(10000,pageNumber(query.page));
  const oldest=query.sort==="oldest";
  const thread=z.uuid().safeParse(query.thread).data;
  const {roots,replies,more,total}=await discussion(episode,user?.id ?? null,page,oldest,thread);
  return <section id="comments" aria-label="Episode comments">
    <div className="section-heading"><h2 className="flex items-center gap-2"><MessageCircle size={22}/>Comments ({total})</h2></div>
    {thread ? <Link href="?sort=newest#comments" className="pill outline-button">All comments</Link> : <>
      <Composer episode={episode}/>
      <nav className="filters mt-4" aria-label="Comment order">
        <Link href="?sort=newest#comments" aria-current={!oldest?"page":undefined}>Newest</Link>
        <Link href="?sort=oldest#comments" aria-current={oldest?"page":undefined}>Oldest</Link>
      </nav>
    </>}
    {!roots.length && <p className="muted py-4">{thread || page>1?"No comments available here.":"No comments yet. Start the conversation."}</p>}
    {roots.map(root=><div key={root.id} className="comment-thread">
      <CommentCard item={root}/>
      <div className="thread-replies">
        {replies.filter(reply=>reply.parent===root.id).map(reply=><CommentCard key={reply.id} item={reply}/>)}
        {!thread && root.replies>3 && <Link className="underline" href={"?thread="+root.id+"#comments"}>View all {root.replies} replies</Link>}
      </div>
    </div>)}
    <Pagination page={page} more={more && page<10000} query={{thread,sort:oldest?"oldest":"newest"}} anchor="#comments"/>
  </section>;
}
