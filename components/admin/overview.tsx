import Link from "next/link";
import {Chart} from "../studio/analytics-charts";
import {DateFields} from "../studio/analytics-dates";
import {comparison} from "@/lib/analytics/filters";
import {platform,labels,snapshots} from "@/lib/admin/analytics";
import {records,type Params} from "@/lib/admin/records";
import {InputError} from "@/lib/input-error";

const format=(n:number|null)=>n===null?"—":n.toLocaleString("en",{maximumFractionDigits:4});
async function Recent(){
  const result=await Promise.all([records("reports"),records("audit-logs"),records("users"),records("podcasts",{publication:"published",sort:"published"})]);
  return <div className="report-grid">{(["reports","audit-logs","users","podcasts"] as const).map((section,i)=>
    <section className="admin-panel" key={section}><h2>{["Recent reports","Administrator activity","New accounts","Recently published podcasts"][i]}</h2>
      {!result[i].rows.length && <p className="muted">No recent records.</p>}
      <ul>{result[i].rows.slice(0,4).map(r=><li key={r.id}><Link href={"/admin/"+section+(i===1?"?q="+r.request:"/"+r.id)}>{r.title}</Link>
        <small>{r.subtitle} · {(r.published??r.created).toISOString().slice(0,10)}</small></li>)}</ul></section>)}</div>;
}
export async function Overview({params,home=false}:{params:Params;home?:boolean}){
  const data=await platform(params).catch(e=>{if(e instanceof InputError)return null;throw e;});
  if(!data) return <p role="alert">Check your dates. <Link href="/admin/analytics">Reset filters</Link></p>;
  const {dates,current,previous,series,range,totals}=data;
  const query=new URLSearchParams({range,from:dates.from,to:dates.to});
  return <>
    {home?<div className="actions"><Link className="pill primary" href="/admin/reports?status=pending">Review reports · {totals.pending}</Link>
      <Link href="/admin/featured">Manage featured shows</Link><Link href="/admin/users">Find account</Link><Link href="/admin/analytics">Platform analytics</Link></div>:
      <form className="admin-filters" action="/admin/analytics"><DateFields dates={dates} range={range}/>
        <button className="pill primary">Apply dates</button><a href={"/api/admin/analytics/export?"+query}>Download CSV</a></form>}
    <h2>Platform totals</h2>
    <dl className="report-metrics">{(Object.keys(snapshots) as (keyof typeof snapshots)[]).map(key=>
      <div key={key}><dt>{snapshots[key]}</dt><dd>{format(totals[key])}</dd></div>)}</dl>
    <h2>{dates.from} – {dates.to} UTC</h2>
    <p className="muted">Active users signed in during this period. Older sign-ins are limited to sessions available at migration.
      {range!=="all" && <> Changes compare with {dates.previous} through the day before this period.</>}</p>
    <dl className="report-metrics">{(Object.keys(labels) as (keyof typeof labels)[]).filter(key=>!home||["active","plays","listeners","hours","registrations"].includes(key)).map(key=>
      <div key={key}><dt>{labels[key]}</dt><dd>{format(current[key])}</dd>{range!=="all" && <dd className="muted">{comparison(current[key],previous[key])}</dd>}</div>)}</dl>
    <div className="report-grid">{(["registrations","podcasts","episodes","plays"] as const).map((key,i)=>
      <Chart key={key} title={["Registrations","Podcast publications","First episode releases","Qualified plays"][i]}
        empty={!series.some(d=>d[key])} data={series.map(d=>({label:d.label,value:d[key]}))}/>)}</div>
    {home?<Recent/>:<>
      <p className="muted">Report outcomes follow submission dates. Closing time includes dismissals. Likes, bookmarks and playlists count surviving records. Rankings use qualified plays.</p>
      <div className="report-grid">{(["shows","tracks","categories","reasons"] as const).map((key,i)=>
        <Chart key={key} title={["Top podcasts","Top episodes","Categories of new podcasts","Report reasons"][i]} mode="top" data={data[key]} empty={!data[key].length}/>)}</div>
    </>}
  </>;
}
