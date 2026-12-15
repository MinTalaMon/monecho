import Link from "next/link";
import Form from "next/form";
import {notFound} from "next/navigation";
import {z} from "zod";
import {requireUser} from "@/lib/session";
import {pageNumber,type Query} from "@/lib/catalog";
import {term} from "@/lib/validations/search";
import {following,libraryEpisodes} from "@/lib/community/library";
import {lists,entries,type Playlist} from "@/lib/community/playlists";
import {timeLabel,trackOf} from "@/lib/listening";
import {ListeningHistory} from "@/components/player/history-list";
import {EmptyState,PodcastCard,Pagination,SectionHeader} from "@/components/catalog/cards";
import {EpisodeList} from "@/components/episodes/list";
import {EntryButtons,PlaylistButtons,PlaylistForm} from "@/components/community/playlists";

const sections = [
  ["following","Following"],["liked","Liked Episodes"],["saved","Saved Episodes"],
  ["playlists","Playlists"],["history","Listening History"],
];

function date(value:Date) {return value.toLocaleDateString("en-GB",{dateStyle:"medium"});}

function ListInfo({list}:{list:Playlist}) {
  return <>
    <p className="whitespace-pre-wrap">{list.description}</p>
    <p className="muted">Private · {list.available} available of {list.size} · {timeLabel(list.seconds)}</p>
    <p className="muted">Created {date(list.created)} · Updated {date(list.updated)}</p>
  </>;
}

async function Playlists({user,parts,query,page}:{user:string;parts:string[];query:Query;page:number}) {
  const [,id,mode]=parts;
  if(parts.length>3 || (mode && mode!=="edit")) notFound();
  if(!id) {
    const items=await lists(user,page);
    return <>
      <div className="section-heading"><h2>Private playlists</h2><Link className="pill primary" href="/library/playlists/create">New playlist</Link></div>
      {!items.length && <p className="muted">Create a playlist to organise your favourite episodes.</p>}
      {items.slice(0,10).map(list=><Link className="playlist-card" key={list.id} href={"/library/playlists/"+list.id}>
        <strong>{list.title}</strong><ListInfo list={list}/>
      </Link>)}
      <Pagination page={page} query={{}} more={items.length>10 && page<10000}/>
    </>;
  }
  if(id==="create" && !mode) return <><SectionHeader title="New playlist"/>
    <PlaylistForm episode={z.uuid().safeParse(query.episode).data}/></>;
  if(!z.uuid().safeParse(id).success) notFound();
  const [list]=await lists(user,1,id);
  if(!list) notFound();
  if(mode) return <><SectionHeader title="Edit playlist"/><PlaylistForm list={list}/></>;
  const rows=await entries(user,id);
  return <>
    <div className="section-heading"><h2>{list.title}</h2><Link href={"/library/playlists/"+id+"/edit"}>Edit playlist</Link></div>
    <ListInfo list={list}/>
    <div className="mt-4"><PlaylistButtons id={id} tracks={rows.flatMap(row=>row.item?[trackOf(row.item)]:[])}/></div>
    {!rows.length && <EmptyState>Use Add to playlist on an episode to put it here.</EmptyState>}
    {rows.map(({entry,item},i)=><div className="playlist-entry" key={entry}>
      {item ? <EpisodeList items={[item]}/> : <p className="muted">This episode is unavailable.</p>}
      <EntryButtons id={id} entry={entry} position={i+1} total={rows.length}/>
    </div>)}
  </>;
}

async function Collection({user,kind,page}:{user:string;kind:"feed"|"saved"|"liked";page:number}) {
  const {items,dates,more}=await libraryEpisodes(user,kind,page);
  const label=kind==="feed"?"New from podcasts you follow":kind==="saved"?"Saved Episodes":"Liked Episodes";
  return <>
    <SectionHeader title={label}/>
    {!items.length && <EmptyState>{kind==="feed"?"New episodes will appear after you follow a podcast.":(kind==="saved"?"Saved episodes":"Liked episodes")+" will appear here."}</EmptyState>}
    {items.map(item=><div key={item.id}>
      {kind!=="feed" && <p className="muted mt-4">{kind==="saved"?"Saved":"Liked"} {date(dates.get(item.id)!)}</p>}
      <EpisodeList items={[item]}/>
    </div>)}
    <Pagination page={page} query={{tab:kind==="feed"?"feed":undefined}} more={more && page<10000}/>
  </>;
}

async function Following({user,query,page}:{user:string;query:Query;page:number}) {
  const feed=query.tab==="feed";
  const updated=query.sort==="updated";
  const q=term.safeParse(query.q).data ?? "";
  const result=feed ? null : await following(user,q,page,updated);
  return <>
    <nav className="filters sort-links" aria-label="Following view">
      <Link href="/library/following" aria-current={!feed?"page":undefined}>Podcasts</Link>
      <Link href="?tab=feed" aria-current={feed?"page":undefined}>New episodes</Link>
    </nav>
    {!result ? <Collection user={user} kind="feed" page={page}/> : <>
      <Form action="/library/following" className="search-filter" key={JSON.stringify([q,updated])}>
        <label>Search followed podcasts<input name="q" maxLength={100} defaultValue={q}/></label>
        <label>Order<select name="sort" defaultValue={updated?"updated":"recent"}>
          <option value="recent">Recently followed</option><option value="updated">Recently updated</option>
        </select></label>
        <button className="pill primary">Apply</button>
      </Form>
      {result.items.length ? <div className="show-grid">{result.items.map(({show,date:added})=><div key={show.id}>
        <PodcastCard show={show}/>
        <p className="muted">Followed {date(added)}</p>
        {show.latest && <Link className="text-sm underline" href={"/episodes/"+show.latest.id}>Latest · {show.latest.title}</Link>}
      </div>)}</div> : <EmptyState>{q?"No followed podcasts match.":"No followed podcasts here yet."}</EmptyState>}
      <Pagination page={page} query={{q,sort:updated?"updated":"recent"}} more={result.more && page<10000}/>
    </>}
  </>;
}

export default async function Library(props:PageProps<"/library/[[...section]]">) {
  const user=await requireUser();
  const [{section=[]},query]=await Promise.all([props.params,props.searchParams]);
  const key=section[0];
  const page=Math.min(10000,pageNumber(query.page));
  if(key && (!sections.some(([id])=>id===key) || (key!=="playlists" && section.length>1))) notFound();
  return <>
    <h1 className="page-title">Library</h1>
    <nav className="filters" aria-label="Library">
      {sections.map(([id,label])=><Link key={id} href={"/library/"+id} aria-current={key===id?"page":undefined}>{label}</Link>)}
    </nav>
    {key==="history" ? <ListeningHistory/> :
      key==="following" ? <Following user={user.id} query={query} page={page}/> :
      key==="playlists" ? <Playlists user={user.id} parts={section} query={query} page={page}/> :
      key==="saved" || key==="liked" ? <Collection user={user.id} kind={key} page={page}/> :
      <><ListeningHistory compact/><Collection user={user.id} kind="feed" page={page}/></>}
  </>;
}
