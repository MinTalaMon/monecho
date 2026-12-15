import Form from "next/form";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight,Download } from "lucide-react";
import { report,type Report,type Performance } from "@/lib/analytics/report";
import { comparison,filters,query,sorts,type Filter } from "@/lib/analytics/filters";
import { InputError } from "@/lib/input-error";
import { timeLabel } from "@/lib/listening";
import { requireUser } from "@/lib/session";
import { DateFields } from "./analytics-dates";
import { Chart } from "./analytics-charts";

type Props={params:Record<string,string|string[]|undefined>;podcast?:string;episode?:string;compact?:boolean};
const base="/studio/analytics";
const rounded=(n:number)=>Number(n.toFixed(4)).toLocaleString("en-US",{maximumFractionDigits:4});
const count=(value:number,noun:string)=>value+" "+noun+(value===1?"":"s");
const pct=(v:number|null)=>v===null?"—":Number(v.toFixed(1))+"%";
const duration=(v:number|null)=>v===null?"—":timeLabel(Math.round(v));
const titleLink=(f:Filter,type:"episodes"|"podcasts",id:string)=>
  base+"/"+type+"/"+id+query(f,{episode:undefined,podcast:undefined,page:1,shows:1});

function Summary({data,compact,episode}:{data:Report;compact:boolean;episode:boolean}) {
  const {current,previous,totals,dates}=data;
  const compared=dates.previous<dates.from && dates.previous>=dates.first;
  function tile(label:string,value:string|number,key?:keyof typeof current) {
    return <div><dt>{label}</dt><dd>{value}</dd>
      {key && compared && <dd className="muted">{comparison(current[key],previous[key])}</dd>}</div>;
  }
  return <>
    <div className="report-note">
      <strong>{dates.from} – {dates.to} UTC</strong>
      {compared?<span>Compared with the preceding period from {dates.previous}</span>:
        <span>Tracking began {dates.first}. {dates.from===dates.previous?"":"No full previous period available."}</span>}
    </div>
    <dl className="report-metrics">
      {tile("Qualified plays",current.plays,"plays")}
      {tile("Unique listeners",current.listeners,"listeners")}
      {tile("Listening hours",rounded(current.hours),"hours")}
      {tile("Completion rate",pct(current.completion),"completion")}
      {!compact && tile("Average duration",duration(current.average),"average")}
      {!compact && tile("Completed sessions",current.completed,"completed")}
      {!episode && <>
        {tile("Current followers",totals.followers)}
        {tile("New follows",current.gained,"gained")}
        {tile("Unfollows",current.lost,"lost")}
        {tile("Net growth",current.net>0?"+"+current.net:current.net,"net")}
      </>}
    </dl>
    {!compact && <div className="report-note">
      <strong>Current totals</strong>
      {!episode && <span>{count(totals.podcasts,"published podcast")} · {count(totals.episodes,"published episode")}</span>}
      <span>{count(totals.likes,"like")} · {count(totals.comments,"visible comment")} · {count(totals.saves,"save")}</span>
    </div>}
    {!current.plays && <p className="muted my-4">No qualified plays in this period.</p>}
    <details className="metric-guide">
      <summary>How listening is measured</summary>
      <p>A play qualifies after 30 seconds of active playback. For episodes under 30 seconds, 90% of the audio must play.
        Completion requires 95% coverage in a qualified session. Skipped sections don’t count.</p>
      <p>Unique listeners count distinct accounts and opted-in browsers with qualified plays.
        One person can use several browsers. Hours include shorter sessions. Average duration uses qualified plays only.</p>
      <p>Sessions belong to their start date in UTC. Follows count changes per podcast. Current totals are independent of dates.
        An em dash means there isn’t enough data.</p>
    </details>
  </>;
}

function EpisodeLinks({items,f,heading}:{items:Performance[];f:Filter;heading:string}) {
  return <section className="analytics-panel"><h3>{heading}</h3>
    {items.length?items.map(e=><Link className="report-item" key={e.id} href={titleLink(f,"episodes",e.id)}>
      <span lang="mnw">{e.title}</span><small>{count(e.plays,"play")}</small></Link>):<p className="muted">No episodes to show.</p>}
  </section>;
}

function Pager({f,field,url,more}:{f:Filter;field:"page"|"shows";url:string;more:boolean}) {
  const n=f[field];
  if(!more && n===1) return null;
  return <nav aria-label={field==="page"?"Episode pages":"Podcast pages"} className="filters mt-4">
    {n>1 && <Link href={url+query(f,{[field]:n-1})}>Previous</Link>}
    <span>Page {n}</span>
    {more && n<10000 && <Link href={url+query(f,{[field]:n+1})}>Next</Link>}
  </nav>;
}

function Episodes({data,f,url}:{data:Report;f:Filter;url:string}) {
  return <>
    <h2 className="report-heading">Episode performance</h2>
    <p className="muted mb-3">Sorted by {sorts[f.sort].toLowerCase()}. Likes, comments and saves show current totals. Scroll across for more columns.</p>
    {data.episodes.length?<div role="region" tabIndex={0} aria-label="Episode performance" className="report-scroll">
      <table><thead><tr>
        {(["published","plays","listeners","hours","average","completion","likes","comments","saves"] as const).map(k=>
          <th scope="col" key={k} aria-sort={f.sort===k?"descending":undefined}>
            <Link href={url+query(f,{sort:k,page:1})}>{k==="published"?"Episode · Published":sorts[k]}{f.sort===k?" ↓":""}</Link></th>)}
      </tr></thead><tbody>
        {data.episodes.slice(0,10).map(e=><tr key={e.id}>
          <th scope="row"><Link href={titleLink(f,"episodes",e.id)} className="flex items-center gap-3">
            {e.art && <Image width={44} height={44} unoptimized className="rounded-lg" src={e.art} alt=""/>}
            <span><span lang="mnw">{e.title}</span><small className="block muted">{e.published?.slice(0,10)??"Unpublished"}</small></span>
          </Link></th>
          <td>{e.plays}</td><td>{e.listeners}</td><td>{rounded(e.hours)}</td><td>{duration(e.average)}</td>
          <td>{pct(e.completion)}</td><td>{e.likes}</td><td>{e.comments}</td><td>{e.saves}</td>
        </tr>)}
      </tbody></table></div>:<p className="muted">No episodes on this page.</p>}
    <Pager f={f} url={url} field="page" more={data.episodes.length>10}/>
  </>;
}

export async function Analytics({params,podcast,episode,compact=false}:Props) {
  const user=await requireUser("creator");
  const url=compact?"/studio":episode?base+"/episodes/"+episode:podcast?base+"/podcasts/"+podcast:base;
  let f:Filter,data:Report;
  try {
    const {range,from,to,sort,page,shows}=params;
    f=filters({range,from,to,sort,page,shows,podcast:episode?undefined:podcast??params.podcast,episode});
    data=await report(user.id,f);
  } catch(error) {
    if(error instanceof InputError && error.status===404) notFound();
    return <div role="alert" className="analytics-panel my-5">
      {error instanceof InputError?error.message:"Analytics could not load. Try again shortly."} <Link className="underline" href={base}>Reset report</Link>
    </div>;
  }
  const item=data.top[0];
  const top=data.top.filter(e=>e.plays);
  const points=(key:"plays"|"listeners"|"hours"|"net")=>data.series.map(p=>({label:p.label,value:p[key]}));
  const noPlays=!data.current.plays;
  return <section className="report">
    <div className="section-heading">
      {compact?<h2>Audience overview</h2>:<h1 className="page-title">{episode?"Episode analytics":podcast?"Podcast analytics":"Analytics"}</h1>}
      {compact?<Link href={base+query(f)}>Full analytics <ArrowUpRight className="inline" size={18}/></Link>:
        <a className="pill outline-button" href={"/api/studio/analytics/export"+query(f)} download><Download size={17}/>Export CSV</a>}
    </div>
    {(episode||podcast) && <div className="mb-5">
      <Link className="muted underline" href={episode?titleLink(f,"podcasts",item.showId):base+query(f,{podcast:undefined})}>
        {episode?item.podcast:"All podcasts"}</Link>
      <h2 className="text-xl font-bold" lang="mnw">{episode?item.title:data.followed[0].title}</h2>
      {episode && <p className="muted">{item.published?"First published "+item.published.slice(0,10):"Unpublished"}</p>}
    </div>}
    <Form className="search-filter report-filter" action={url} key={query(f)}>
      <DateFields dates={data.dates} range={f.range}/>
      {!episode && !podcast && <label>Podcast<select name="podcast" defaultValue={f.podcast??""}>
        <option value="">All podcasts</option>
        {data.options.map(p=><option value={p.id} key={p.id}>{p.title}</option>)}
      </select></label>}
      {!episode && !compact && <label>Sort episodes<select name="sort" defaultValue={f.sort}>
        {Object.entries(sorts).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>}
      <button className="pill primary">Apply filters</button>
    </Form>
    <Summary data={data} compact={compact} episode={!!episode}/>
    {compact?<div className="report-grid">
      <EpisodeLinks items={data.recent} heading="Recent releases" f={f}/>
      <EpisodeLinks items={top.slice(0,3)} heading="Most played" f={f}/>
    </div>:<>
      <h2 className="report-heading">Performance by {data.dates.unit}</h2>
      <div className="report-grid">
        <Chart title="Qualified plays" data={points("plays")} empty={noPlays}/>
        <Chart title="Unique listeners" data={points("listeners")} empty={noPlays}/>
        <Chart title="Listening hours" data={points("hours")} mode="hours" empty={!data.current.hours}/>
        {!episode && <Chart title="Net follower growth" data={points("net")} empty={!data.current.gained && !data.current.lost}/>}
        {episode && (data.retention?<Chart mode="retention" title="Estimated playback retention"
          data={data.retention.map((value,i)=>({label:i*10+"–"+(i+1)*10+"%",value}))}/>:
          <div className="analytics-panel"><h3>Estimated playback retention</h3>
            <p className="muted">Available after five distinct listeners qualify in this period.</p></div>)}
      </div>
      {episode?<p className="muted">Retention estimates the share of qualified sessions playing any part of each segment. Playback cannot measure attention.</p>:<>
        {!podcast && <>
          <h2 className="report-heading">Podcast performance</h2>
          <div className="report-grid">
            <section className="analytics-panel"><h3>Podcasts by qualified plays</h3>
              {!data.podcasts.length && <p className="muted">No podcasts on this page.</p>}
              {data.podcasts.slice(0,10).map(p=><Link className="report-item" href={titleLink(f,"podcasts",p.id)} key={p.id}>
                <span lang="mnw">{p.title}</span><small>{count(p.plays,"play")} · {count(p.listeners,"listener")}</small></Link>)}
              <Pager f={f} url={url} field="shows" more={data.podcasts.length>10}/>
            </section>
            <section className="analytics-panel"><h3>Most followed podcasts</h3>
              {!data.followed.length && <p className="muted">No podcasts yet.</p>}
              {data.followed.map(p=><Link className="report-item" href={titleLink(f,"podcasts",p.id)} key={p.id}>
                <span lang="mnw">{p.title}</span><small>{count(p.followers,"current follower")}</small></Link>)}
            </section>
          </div>
        </>}
        {!!top.length && <Chart title="Top episodes by qualified plays" mode="top" data={top.map(e=>({label:e.title,value:e.plays}))}/>}
        <Episodes data={data} f={f} url={url}/>
      </>}
    </>}
  </section>;
}
