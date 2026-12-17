import {z} from "zod";
import {getPool} from "../db";
import {reasons} from "../community/options";

export type Params=Record<string,string|string[]|undefined>;
export type Entry={
  id:string;version:string;title:string;subtitle:string;status:string;created:Date;
  image?:string;description?:string;role?:string;verified?:boolean;last_seen?:string;
  creator?:string;podcast?:string;episode?:string;owner?:string;slug?:string;categories?:string;
  published?:Date;moderation?:string;audio?:string;duration?:number;position?:number;eligible?:boolean;
  podcasts?:number;live?:number;episodes?:number;followers?:number;plays?:number;reports?:number;
  reporter?:string;assigned_to?:string;reviewer?:string;resolved_at?:Date;target:string;kind:string;
  actor?:string;request?:string;delta?:string;report?:string;
};
const target="coalesce(r.podcast_id,r.episode_id,r.creator_id,r.comment_id)";
const owner="coalesce(m.user_id,c.user_id)";
const reportCount=(kind:string,id:string)=>"(SELECT count(*)::int FROM reports r WHERE target_type='"+kind+"' AND "+target+"="+id+") reports";
const publication=["draft","published","archived"],moderation=["allowed","restricted"];
const content={creator:"c.id",publication:"t.status",moderation:"t.moderation"};
type Source={from:string;fields:string;search:string[];filters:Record<string,string>;options?:Record<string,readonly string[]>;date?:string;where?:string;order?:string};
const podcast:Source={
  from:"podcasts t JOIN creators c ON c.id=t.creator_id",
  fields:`t.title,c.display_name subtitle,t.status,t.moderation,t.description,t.slug,t.creator_id creator,c.user_id owner,
    t.featured_order position,t.published_at published,t.id IN (SELECT id FROM public_podcasts) eligible,
    CASE WHEN t.cover_image_key IS NOT NULL THEN '/api/admin/media/podcast/'||t.id END image,
    (SELECT string_agg(k.name,', ' ORDER BY k.name) FROM podcast_categories pc JOIN categories k ON k.id=pc.category_id WHERE pc.podcast_id=t.id) categories,
    (SELECT count(*)::int FROM episodes WHERE podcast_id=t.id) episodes,
    (SELECT count(*)::int FROM podcast_follows WHERE podcast_id=t.id) followers,${reportCount("podcast","t.id")}`,
  search:["t.title_key","catalog_key(c.display_name)","t.slug"],
  filters:{...content,category:"EXISTS(SELECT 1 FROM podcast_categories pc JOIN categories k ON k.id=pc.category_id WHERE pc.podcast_id=t.id AND k.slug=?)"},
  options:{publication,moderation}
};
const audit:Source={
  from:`audit_logs t JOIN "user" u ON t.actor_id=u.id LEFT JOIN moderation_actions d ON t.moderation_id=d.id`,
  fields:`t.action title,u.email subtitle,t.entity_type status,t.entity_id target,t.actor_id actor,t.request_id request,
    d.report_id report,t.reason description,concat_ws(' → ',coalesce(t.previous_values->>'state',t.previous_values->>'role'),
    coalesce(t.new_values->>'state',t.new_values->>'role')) delta`,
  search:["catalog_key(t.action)","catalog_key(u.email)","catalog_key(t.entity_id)","t.request_id::text"],
  filters:{actor:"t.actor_id",action:"t.action",type:"t.entity_type",target:"t.entity_id",report:"d.report_id"},
  options:{type:["user","creator","episode","podcast","category","comment","report","settings","analytics"]}
};
const sources={
  users:{
    from:'"user" t JOIN profiles f ON f.user_id=t.id',date:'t."createdAt"',
    fields:`f.display_name title,concat_ws(' · ','@'||f.username,t.email) subtitle,f.avatar_url image,t.role,t."emailVerified" verified,
      CASE WHEN t.suspended THEN 'suspended' ELSE 'active' END status,
      (SELECT max(day)::text FROM sign_in_days WHERE user_id=t.id) last_seen,
      (SELECT id FROM creators WHERE user_id=t.id) creator`,
    search:["catalog_key(t.name||' '||t.email)","catalog_key(f.display_name||' '||coalesce(f.username,''))"],
    filters:{role:"t.role",status:"CASE WHEN t.suspended THEN 'suspended' ELSE 'active' END",verification:`CASE WHEN t."emailVerified" THEN 'verified' ELSE 'unverified' END`},
    options:{role:["user","creator","admin"],status:["active","suspended"],verification:["verified","unverified"]}
  },
  creators:{
    from:"creators t",fields:`t.display_name title,'@'||t.slug subtitle,t.avatar_url image,t.biography description,t.user_id owner,t.publishing status,
      (SELECT count(*)::int FROM podcasts WHERE creator_id=t.id) podcasts,
      (SELECT count(*)::int FROM podcasts WHERE creator_id=t.id AND id IN (SELECT id FROM public_podcasts)) live,
      (SELECT count(*)::int FROM episodes e JOIN podcasts p ON p.id=e.podcast_id WHERE p.creator_id=t.id) episodes,
      (SELECT count(*)::int FROM podcast_follows f JOIN podcasts p ON p.id=f.podcast_id WHERE p.creator_id=t.id) followers,
      (SELECT count(s.qualified_at)::int FROM listening_sessions s JOIN episodes e ON e.id=s.episode_id JOIN podcasts p ON p.id=e.podcast_id WHERE p.creator_id=t.id) plays,
      ${reportCount("creator","t.id")}`,
    search:["catalog_key(t.display_name||' '||t.slug)"],filters:{status:"t.publishing"},options:{status:["active","restricted","suspended"]}
  },
  podcasts:podcast,
  featured:{...podcast,where:"t.id IN (SELECT id FROM public_podcasts)",order:"t.featured_order NULLS LAST,t.featured_at DESC,",filters:{},options:{}},
  episodes:{
    from:"episodes t JOIN podcasts p ON p.id=t.podcast_id JOIN creators c ON p.creator_id=c.id",
    fields:`t.title,p.title||' · '||c.display_name subtitle,t.status,t.moderation,t.description,t.podcast_id podcast,c.id creator,c.user_id owner,
      t.audio_status audio,t.duration_seconds duration,t.published_at published,
      CASE WHEN coalesce(t.artwork_object_key,p.cover_image_key) IS NOT NULL THEN '/api/admin/media/episode/'||t.id END image,
      (SELECT count(qualified_at)::int FROM listening_sessions WHERE episode_id=t.id) plays,${reportCount("episode","t.id")}`,
    search:["t.title_key","p.title_key","catalog_key(c.display_name)"],filters:{...content,podcast:"p.id"},options:{publication,moderation}
  },
  categories:{
    from:"categories t",fields:`t.name title,t.slug subtitle,t.slug,t.description,t.display_order position,
      CASE WHEN t.is_active THEN 'active' ELSE 'archived' END status,
      (SELECT count(*)::int FROM podcast_categories WHERE category_id=t.id) podcasts`,
    search:["catalog_key(t.name)","t.slug"],filters:{},order:"t.display_order,t.name,"
  },
  comments:{
    from:"comments t JOIN profiles f ON f.user_id=t.user_id JOIN episodes e ON e.id=t.episode_id JOIN podcasts p ON p.id=e.podcast_id",
    fields:`coalesce(nullif(t.content,''),'Deleted comment') title,f.display_name||' · '||e.title||' · '||p.title subtitle,
      t.user_id owner,t.status,e.id episode,p.id podcast,${reportCount("comment","t.id")}`,
    search:["catalog_key(t.content)","catalog_key(f.display_name)"],
    filters:{status:"t.status",reported:"CASE WHEN EXISTS(SELECT 1 FROM reports r WHERE target_type='comment' AND "+target+"=t.id) THEN 'yes' ELSE 'no' END"},
    options:{status:["visible","hidden","removed","deleted"],reported:["yes","no"]}
  },
  reports:{
    from:`reports r JOIN "user" u ON u.id=r.reporter_id LEFT JOIN "user" a ON a.id=r.assigned_to
      LEFT JOIN comments m ON m.id=r.comment_id LEFT JOIN episodes e ON e.id=coalesce(r.episode_id,m.episode_id)
      LEFT JOIN podcasts p ON p.id=coalesce(r.podcast_id,e.podcast_id) LEFT JOIN creators c ON c.id=coalesce(r.creator_id,p.creator_id)`,
    fields:`r.reason title,r.target_type||' · '||coalesce(nullif(left(m.content,120),''),e.title,p.title,c.display_name) subtitle,
      r.status,r.description,u.email reporter,r.reporter_id actor,r.assigned_to,a.email reviewer,r.resolved_at,r.target_type kind,${target} target,${owner} owner`,
    search:["r.id","catalog_key(r.description)","catalog_key(r.reason)","catalog_key(u.email)","p.title_key","e.title_key","catalog_key(m.content)","catalog_key(c.display_name)"],
    filters:{status:"r.status",type:"r.target_type",reason:"r.reason",target,owner,assigned:"r.assigned_to"},
    options:{status:["pending","under_review","resolved","dismissed"],type:["podcast","episode","comment","creator"],reason:reasons}
  },
  moderation:{...audit,where:"t.moderation_id IS NOT NULL"},"audit-logs":audit
} satisfies Record<string,Source>;
export type Section=keyof typeof sources;
export function isSection(key:string):key is Section {return Object.hasOwn(sources,key);}
export function source(key:Section):Source {return sources[key];}

export function recordStatement(section:Section,params:Params={},id?:string) {
  const spec=source(section),alias=section==="reports"?"r":"t",date=spec.date??alias+".created_at";
  const values:string[]=[],conditions=[spec.where??"true"];
  const bind=(v:string)=>"$"+values.push(v);
  const get=(key:string)=>typeof params[key]==="string"?params[key].trim().slice(0,160):"";
  if(id) conditions.push(alias+".id="+bind(id));
  if(get("q")) {
    const q="catalog_key("+bind(get("q"))+")";
    const matches=spec.search.map(field=>{
      const indexed=section==="users" || section==="creators" || field==="catalog_key(t.content)" ||
        (field==="t.title_key" && get("publication")==="published");
      if(field==="catalog_key(t.content)")return "(t.status<>'deleted' AND search_pairs("+field+") @> search_pairs("+q+") AND strpos("+field+","+q+")>0)";
      return "("+(indexed?"search_pairs("+field+") @> search_pairs("+q+") AND ":"")+"strpos("+field+","+q+")>0)";
    });
    conditions.push("("+matches.join(" OR ")+")");
  }
  for(const [key,field] of Object.entries(spec.filters)){
    if(get(key)) conditions.push(field.includes("?")?field.replace("?",bind(get(key))):field+"="+bind(get(key)));
  }
  for(const key of ["from","to"]) if(z.iso.date().safeParse(get(key)).success)
    conditions.push(date+(key==="from"?">=":"<")+bind(get(key)+"T00:00:00Z")+"::timestamptz"+(key==="to"?" + interval '1 day'":""));
  const page=z.coerce.number().int().min(1).max(10000).catch(1).parse(get("page"));
  const sort=get("sort")==="oldest"?date+" ASC":get("sort")==="published" && section==="podcasts"?"t.published_at DESC NULLS LAST":date+" DESC";
  const text=`SELECT ${alias}.id::text id,${alias}.xmin::text version,${date} created,${spec.fields}
    FROM ${spec.from} WHERE ${conditions.join(" AND ")}
    ORDER BY ${spec.order??""}${sort},${alias}.id LIMIT 11 OFFSET ${(page-1)*10}`;
  return {text,values,page};
}
export async function records(section:Section,params:Params={},id?:string) {
  const {text,values,page}=recordStatement(section,params,id);
  const result=await getPool().query<Entry>(text,values);
  return {rows:result.rows.slice(0,10),more:result.rows.length>10,page};
}
export async function notes(id:string,page:number) {
  return (await getPool().query<{email:string;body:string;created_at:Date}>(`SELECT u.email,n.body,n.created_at FROM report_notes n
    JOIN "user" u ON u.id=n.actor_id WHERE n.report_id=$1 ORDER BY n.created_at DESC,n.id LIMIT 11 OFFSET $2`,[id,(page-1)*10])).rows;
}
