import Link from "next/link";
import Image from "next/image";
import {notFound} from "next/navigation";
import {UserRound} from "lucide-react";
import {records,source,notes,isSection,type Section,type Params,type Entry} from "@/lib/admin/records";
import {Decision} from "./decision";

const date=(d?:Date)=>d?d.toISOString().slice(0,16).replace("T"," ")+" UTC":"—";
const titles={users:"Users",creators:"Creators",podcasts:"Podcasts",episodes:"Episodes",categories:"Categories",
  comments:"Comments",reports:"Reports",featured:"Featured Content",moderation:"Moderation","audit-logs":"Audit Logs"};
const singular=(section:Section)=>section.slice(0,-1);
function path(section:Section,id:string){
  return "/admin/"+(section==="featured"?"podcasts":section)+"/"+encodeURIComponent(id)+(section==="categories"?"/edit":"");
}
function badge(text?:string){
  return text && <span className="admin-badge" data-alert={["removed","restricted","suspended","pending","unverified","failed"].includes(text)}>{text.replaceAll("_"," ")}</span>;
}
function Status({row:r}:{row:Entry}){
  return <>{badge(r.status)}{badge(r.role)}{badge(r.moderation)}{badge(r.audio)}
    {r.verified!==undefined && badge(r.verified?"verified":"unverified")}
    {r.reports!==undefined && <small>Reports · {r.reports}</small>}
    {r.kind && <small>{r.reviewer??"Unassigned"}</small>}</>;
}
function Portrait({row:r,size=48}:{row:Entry;size?:number}){
  return r.image?<Image width={size} height={size} src={r.image} referrerPolicy="no-referrer" className="admin-avatar" alt="" unoptimized/>:
    r.role||r.live!==undefined?<UserRound className="admin-avatar bg-muted p-2" size={size} aria-hidden/>:null;
}
function Order({value}:{value?:number}){
  return <label>Display order<input type="number" name="order" required min={0} max={99999} defaultValue={value??100}/></label>;
}
function Feature({row:r}:{row:Entry}){
  const args={subject:r.title,id:r.id,version:r.version};
  return <div className="actions">
    {r.eligible && <Decision {...args} action="feature" label={r.position==null?"Feature podcast":"Change order"}><Order value={r.position}/></Decision>}
    {r.position!=null && <Decision {...args} action="unfeature" label="Unfeature"/>}
    {r.eligible && <Link href={"/podcasts/"+r.slug}>Preview</Link>}
  </div>;
}
function Enforcement({area,row:r,report,actor}:{area:Section;row:Entry;report?:Entry;actor:string}){
  const args={id:r.id,version:r.version,subject:r.title,report:report?.id,reportVersion:report?.version};
  if(area==="users" && actor===r.id)return <p>Your own account is protected.</p>;
  if(area==="users")return <div className="actions">
    {r.status==="active"?<><Decision {...args} action="warn" label="Issue warning"/>
      <Decision {...args} action="suspendAccount" label="Suspend account"><p>Revokes all sessions and hides this account’s shows.</p></Decision>
      {!report && r.verified && <Decision {...args} action="role" label="Change role">
        <label>New role<select name="role" required defaultValue=""><option value="">Choose role</option>
          {["user",...(r.creator?["creator"]:[]),"admin"].filter(role=>role!==r.role).map(role=><option key={role}>{role}</option>)}</select></label>
        <p>All sessions will end. Admin grants access to private moderation records.</p></Decision>}</>:
      <Decision {...args} action="restoreAccount" label="Restore account"/>}
  </div>;
  if(area==="creators")return <div className="actions">
    {r.status==="active" && <Decision {...args} action="restrictCreator" label="Restrict publishing"><p>Blocks publication and edits to live material. Existing shows stay public.</p></Decision>}
    {r.status!=="suspended" && <Decision {...args} action="suspendCreator" label="Suspend creator"><p>Closes Studio and hides shows. Listener access stays open.</p></Decision>}
    {r.status!=="active" && <Decision {...args} action="restoreCreator" label="Restore creator"/>}
  </div>;
  if(area==="comments")return r.status!=="deleted" && <Decision {...args} action={r.status==="removed"?"restoreComment":"hideComment"} label={r.status==="removed"?"Restore comment":"Hide comment"}/>;
  if(area==="podcasts"||area==="episodes"){
    const restore=r.moderation==="restricted";
    return <Decision {...args} action={area==="episodes"?restore?"restoreEpisode":"restrictEpisode":restore?"restorePodcast":"restrictPodcast"}
      label={(restore?"Restore ":"Restrict ")+singular(area)}>
      <p>{restore?"Creator publication and parent restrictions still apply.":"Hides public content and blocks new playback links. Existing signed links can remain usable until expiry."}</p></Decision>;
  }
}
function Category({row:r}:{row?:Entry}){
  const args={subject:r?.title??"New category",id:r?.id,version:r?.version};
  return <section className="admin-panel"><h2>{args.subject}</h2>
    {r && <><p>{badge(r.status)} /{r.slug} · Order {r.position} · {r.podcasts} podcasts</p><p>{r.description}</p></>}
    <div className="actions"><Decision {...args} action={r?"editCategory":"createCategory"} label={r?"Edit category":"Create category"}>
      <label>Name<input name="name" required defaultValue={r?.title} maxLength={80}/></label>
      <label>Slug<input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={80} defaultValue={r?.slug}/></label>
      <label>Description<textarea name="description" defaultValue={r?.description} maxLength={500}/></label>
      <Order value={r?.position}/></Decision>
      {r && <Decision subject={r.title} id={r.id} version={r.version} action={r.status==="active"?"archiveCategory":"activateCategory"} label={r.status==="active"?"Archive category":"Activate category"}/>}
    </div></section>;
}
function Search({area,params}:{area:Section;params:Params}){
  const {filters,options}=source(area);
  const value=(k:string)=>typeof params[k]==="string"?params[k]:"";
  const url="/admin/"+area;
  return <form action={url} className="admin-filters">
    <label>Search<input type="search" name="q" maxLength={160} defaultValue={value("q")} placeholder={"Search "+titles[area].toLowerCase()}/></label>
    {Object.keys(filters).map(k=>{
      const choices=options?.[k];
      const field=({actor:"Admin ID",creator:"Creator ID",podcast:"Podcast ID",category:"Category slug",assigned:"Assigned admin ID"} as Record<string,string>)[k]??k[0].toUpperCase()+k.slice(1);
      if(["report","assigned","owner","target"].includes(k) && !value(k))return null;
      return <label key={k}>{field}{choices?<select name={k} defaultValue={value(k)}><option value="">All</option>
        {choices.map(v=><option value={v} key={v}>{v.replaceAll("_"," ")}</option>)}</select>:<input name={k} defaultValue={value(k)}/>}</label>;
    })}
    {(area==="moderation"||area==="audit-logs") && <><label>From<input name="from" type="date" defaultValue={value("from")}/></label>
      <label>Through<input name="to" type="date" defaultValue={value("to")}/></label></>}
    {area!=="categories" && area!=="featured" && <label>Sort<select name="sort" defaultValue={value("sort")}><option value="">Newest first</option>
      <option value="oldest">Oldest first</option>{area==="podcasts" && <option value="published">Recently published</option>}</select></label>}
    <button className="pill primary">Apply</button><Link href={url}>Reset</Link></form>;
}
function Pager({params,page,more}:{params:Params;page:number;more:boolean}){
  const query=new URLSearchParams();
  for(const [k,v] of Object.entries(params)) if(typeof v==="string" && v)query.set(k,v);
  const href=(n:number)=>{query.set("page",String(n));return "?"+query;};
  return <nav className="actions" aria-label="Pagination">{page>1 && <Link href={href(page-1)}>Previous</Link>} Page {page}
    {more && <Link href={href(page+1)}>Next</Link>}</nav>;
}
export async function Directory({area,params}:{area:Section;params:Params}){
  const {rows,page,more}=await records(area,params);
  const audit=area==="audit-logs"||area==="moderation";
  return <><h1>{titles[area]}</h1>
    {area==="categories" && <><Link href="/admin/categories/create">New category</Link>{params.created==="yes" && <p role="status">Category created.</p>}</>}
    {area==="featured" && <p>Public podcasts only. Lower numbers appear first. <Link href="/">Preview home</Link></p>}
    <Search area={area} params={params}/>
    {!rows.length?<p className="admin-panel">No matching records.</p>:<div className="admin-table"><table aria-label={titles[area]}>
      <thead><tr><th>{audit?"Action and actor":"Record"}</th><th>{audit?"Target and change":"State"}</th><th>{audit?"Reason":"Created"}</th></tr></thead>
      <tbody>{rows.map(r=><tr key={r.id}><td><Portrait row={r}/>
        {audit?<><strong>{r.title}</strong><small><Link href={"/admin/users/"+r.actor}>{r.subtitle}</Link> · {r.actor}</small>
          <small>{date(r.created)} · Request {r.request}</small></>:<>
          <Link href={path(area,r.id)}>{r.title}</Link><small>{r.subtitle}</small>
          {r.position!=null && <small>Order {r.position}</small>}
          {area==="featured" && <Feature row={r}/>}</>}</td>
        <td><Status row={r}/>{audit && <><small>{r.target}</small>{r.delta}{r.report && <small><Link href={"/admin/reports/"+r.report}>Report</Link></small>}</>}</td>
        <td>{audit?r.description:date(r.created)}{area==="categories" && <small>{r.podcasts} podcasts</small>}
          {area==="comments" && <div className="actions"><Link href={"/admin/users/"+r.owner}>Author</Link><Link href={"/admin/reports?type=comment&target="+r.id}>Reports</Link></div>}</td></tr>)}</tbody>
    </table></div>}
    <Pager params={params} page={page} more={more}/></>;
}
function Summary({area,row:r}:{area:Section;row:Entry}){
  const info={"Record ID":r.id,Created:date(r.created),"Last sign-in":area==="users"?r.last_seen??"Unknown":undefined,
    Publication:r.published!==undefined?date(r.published):undefined,Categories:r.categories??undefined,Podcasts:r.podcasts,
    "Public podcasts":r.live,Episodes:r.episodes,Followers:r.followers,"Qualified plays":r.plays,Duration:r.duration?r.duration+" seconds":undefined};
  return <section className="admin-panel">
    <Portrait row={r} size={90}/><h2>{r.title}</h2><div>{r.subtitle}</div><Status row={r}/>
    <dl className="clear-both pt-3">{Object.entries(info).filter(([,v])=>v!==undefined).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    {r.description && <p className="whitespace-pre-wrap">{r.description}</p>}
    {r.audio==="ready" && <><audio aria-label="Private moderation preview" controls preload="none" src={"/api/admin/media/audio/"+r.id}/>
      <small>Private preview. Sign in again if your session is older than 30 minutes.</small></>}
    <div className="actions">
      {r.owner && <Link href={"/admin/users/"+r.owner}>Account</Link>}
      {r.creator && <Link href={"/admin/creators/"+r.creator}>Creator</Link>}
      {r.podcast && <Link href={"/admin/podcasts/"+r.podcast}>Podcast</Link>}
      {r.episode && <Link href={"/admin/episodes/"+r.episode}>Episode</Link>}
      {area==="creators" && <Link href={"/admin/podcasts?creator="+r.id}>Podcasts</Link>}
      {area==="podcasts" && <Link href={"/admin/episodes?podcast="+r.id}>Episodes</Link>}
      <Link href={"/admin/reports?"+(area==="users"?"owner=":"type="+singular(area)+"&target=")+r.id}>Related reports</Link>
      <Link href={"/admin/moderation?type="+singular(area)+"&target="+r.id}>Moderation history</Link>
    </div></section>;
}
async function ReportDetails({row:r,actor,params}:{row:Entry;actor:string;params:Params}){
  const area=r.kind+"s";
  if(!isSection(area))notFound();
  const page=Math.max(1,Math.min(10000,Math.floor(Number(params.page)||1)));
  const [target,owner,memo]=await Promise.all([records(area,{},r.target),records("users",{},r.owner),notes(r.id,page)]);
  const item=target.rows[0],account=owner.rows[0];
  if(!item||!account)notFound();
  const args={subject:r.title+" · "+r.id,id:r.id,version:r.version};
  const reviewing=r.status==="under_review" && actor===r.assigned_to;
  return <><section className="admin-panel"><h2>{r.title} {badge(r.status)}</h2><p>{r.id} · {r.kind}</p>
    <dl><div><dt>Reporter</dt><dd><Link href={"/admin/users/"+r.actor}>{r.reporter}</Link></dd></div>
      <div><dt>Assigned to</dt><dd>{r.reviewer??"Unassigned"}</dd></div>
      <div><dt>Submitted</dt><dd>{date(r.created)}</dd></div><div><dt>Closed</dt><dd>{date(r.resolved_at)}</dd></div></dl>
    <p>{r.description||"No additional description."}</p>
    <div className="actions"><Link href={"/admin/moderation?report="+r.id}>Decisions</Link>
      {["under_review","pending"].includes(r.status) && <Decision {...args} action="assign" label="Assign review">
        <label>Admin ID<input name="assignee" placeholder="Leave empty to assign to yourself"/></label></Decision>}</div>
  </section>
  <Summary area={area} row={item}/>
  {reviewing && <section className="admin-panel"><h2>Review actions</h2><p>Choose a proportionate response. You can close the review without enforcement.</p>
    <Enforcement actor={actor} area={area} row={item} report={r}/><p>Account · {account.title}</p>
    <Enforcement actor={actor} area="users" row={account} report={r}/></section>}
  <section className="admin-panel"><h2>Internal notes</h2>
    {!memo.length && <p>No notes yet.</p>}
    {memo.slice(0,10).map((n,i)=><p key={i}>{n.body}<small>{n.email} · {date(n.created_at)}</small></p>)}
    {(memo.length>10||page>1) && <Pager params={params} page={page} more={memo.length>10}/>}
    {reviewing && <div className="actions">
      <Decision {...args} action="note" label="Add note"><label>Private note<textarea name="note" maxLength={1500} required/></label></Decision>
      <Decision {...args} action="resolve" label="Resolve report"/><Decision {...args} action="dismiss" label="Dismiss report"/>
    </div>}</section></>;
}
export async function Detail({area,id,actor,params}:{area:Section;id:string;actor:string;params:Params}){
  if(area==="categories" && id==="create")return <><h1>Create category</h1><Category/></>;
  const r=(await records(area,{},id)).rows[0];
  if(!r)notFound();
  return <><h1>{titles[area]} / Details</h1>
    {area==="categories"?<Category row={r}/>:area==="reports"?<ReportDetails row={r} actor={actor} params={params}/>:<>
      <Summary area={area} row={r}/>
      <div className="actions"><Enforcement row={r} area={area} actor={actor}/></div>
      {area==="podcasts" && <Feature row={r}/>}</>}</>;
}
