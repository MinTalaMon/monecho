import { z } from "zod";
import { InputError } from "../input-error";

export const sorts={plays:"Qualified plays",listeners:"Unique listeners",hours:"Listening hours",
  average:"Average duration",completion:"Completion",published:"Newest first",likes:"Likes",comments:"Comments",saves:"Saves"};
export const ranges={today:"Today",7:"Last 7 days",30:"Last 30 days",90:"Last 90 days",all:"All time",custom:"Custom dates"};
const optionalId=z.union([z.uuid(),z.literal("")]).optional().transform(v=>v||undefined);
const date=z.union([z.iso.date(),z.literal("")]).optional();
const schema=z.strictObject({
  range:z.enum(["today","7","30","90","all","custom"]).default("30"),
  from:date,to:date,podcast:optionalId,episode:optionalId,
  sort:z.enum(Object.keys(sorts) as [keyof typeof sorts,...(keyof typeof sorts)[]]).default("plays"),
  page:z.coerce.number().int().min(1).max(10000).default(1),
  shows:z.coerce.number().int().min(1).max(10000).default(1),
});
export type Filter=z.infer<typeof schema>;
export function filters(params:unknown):Filter {
  const result=schema.safeParse(params);
  if(!result.success) throw new InputError("Check the report filters.");
  return result.data;
}
const day=86400000;
const iso=(d:number)=>new Date(d).toISOString().slice(0,10);
export function period(f:Filter,first:string,now=new Date()) {
  const today=Date.parse(iso(+now));
  const end=f.range==="custom"?Date.parse(f.to||""):today;
  const start=f.range==="custom"?Date.parse(f.from||""):f.range==="all"?Date.parse(first):
    today-((f.range==="today"?1:Number(f.range))-1)*day;
  const days=(end-start)/day+1;
  if(!Number.isFinite(days) || days<1 || end>today || start<0 || (days>366*5 && f.range!=="all"))
    throw new InputError("Choose valid dates through today, up to five years apart.");
  return {from:iso(start),to:iso(end),until:iso(end+day),previous:iso(f.range==="all"?start:start-days*day),
    unit:days<=90?"day":days<=365?"week":"month",first};
}
export type Period=ReturnType<typeof period>;

export function query(f:Filter,changes:Partial<Filter>={}) {
  const params=new URLSearchParams();
  for(const [key,value] of Object.entries({...f,...changes})) {
    if(value!==undefined && value!=="" && !(["page","shows"].includes(key)&&value===1))
      params.set(key,String(value));
  }
  return "?"+params;
}
export function comparison(value:number|null,before:number|null) {
  if(value===null || before===null || before<0) return "Unavailable";
  if(!before) return value>0?"New activity":value===0?"No change":"Unavailable";
  const change=(value-before)*100/before;
  return (change>0?"+":"")+Number(change.toFixed(1))+"%";
}
