import type { Report,Metrics } from "./report";

type Cell=string|number|null;
export function cell(value:Cell) {
  if(value==null) return "";
  if(typeof value==="number") return String(Number(value.toFixed(6)));
  const text=/^[\s\u0000-\u001f]*[=+@\-＝＋－＠]|^[\t\r\n]/u.test(value)?"'"+value:value;
  return '"'+text.replaceAll('"','""')+'"';
}
export function csv(report:Report) {
  const {dates,current,totals,episodes,podcasts}=report;
  const rows:Cell[][]=[["From UTC","Through UTC","Scope","Podcast","Episode","Published UTC","Qualified plays",
    "Unique listeners","Listening hours","Average seconds","Completed","Completion percent",
    "Current likes","Current comments","Current saves","Current followers","New follows","Unfollows","Net growth",
    "Currently published podcasts","Currently published episodes"]];
  const metrics=(m:Metrics)=>[m.plays,m.listeners,m.hours,m.average,m.completed,m.completion];
  const datesOf=[dates.from,dates.to];
  rows.push([...datesOf,"Overview","","","",...metrics(current),totals.likes,totals.comments,totals.saves,
    totals.followers,current.gained,current.lost,current.net,totals.podcasts,totals.episodes]);
  for(const p of podcasts) rows.push([...datesOf,"Podcast",p.title,"","",...metrics(p),null,null,null,
    p.followers,p.gained,p.lost,p.net,null,null]);
  for(const e of episodes) rows.push([...datesOf,"Episode",e.podcast,e.title,e.published,...metrics(e),
    e.likes,e.comments,e.saves,null,null,null,null,null,null]);
  return "\uFEFF"+rows.map(row=>row.map(cell).join(",")).join("\r\n")+"\r\n";
}
