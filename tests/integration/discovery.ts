import { expect } from "vitest";
import type pg from "pg";
import { publicTopics, publishedShows, publicCreators } from "../../lib/catalog";
import { search, suggestions, searchStatement, suggestionStatement } from "../../lib/search";
import { activity, activitySql, recommendations } from "../../lib/discovery";
import { pageSize, searchSchema } from "../../lib/validations/search";

export async function checkDiscovery(client:pg.Client,owner:string,other:string,show:string,id:string) {
  const find = (q:string, options={}) => search(searchSchema.parse({q,...options}));
  const title="ဘာသာမန် Café";
  await client.query(`UPDATE podcasts SET title=$2,is_featured=true,featured_at=now(),featured_order=2 WHERE id=$1`,[show,title]);
  await client.query(`INSERT INTO podcast_categories SELECT $1,id FROM categories WHERE slug IN ('mon-history','mon-culture','hidden')`,[show]);
  await client.query("UPDATE episodes SET title=$2 WHERE id=$1",[id,"လိက်မန်  Radio"]);
  expect((await find(" ဘာသာမန်   cafe\u0301 ")).results[0]).toMatchObject({kind:"podcasts",item:{title}});
  expect((await find("လိက်မန် radio")).results[0]).toMatchObject({kind:"episodes",item:{id}});
  expect((await find("သၞာၚ်")).total).toBe(11);
  expect((await find("unique-owner")).results[0].kind).toBe("creators");
  expect((await find("second-owner")).total).toBe(0);
  expect((await find("mon culture")).results[0].kind).toBe("categories");
  expect((await find("hidden")).total).toBe(0);
  expect((await find("ဘာသာမန်",{category:"hidden"})).total).toBe(0);
  expect((await find("ဘာသာမန်",{category:"mon-culture"})).total).toBe(12);
  expect((await find("%_")).total).toBe(0);
  expect((await find("' OR TRUE --")).total).toBe(0);
  expect((await suggestions("ဘာသာ")).map(x=>x.kind)).toContain("podcasts");
  expect((await suggestions("လိက်မန်")).map(x=>x.kind)).toContain("episodes");
  expect((await suggestions("unique-owner"))[0].kind).toBe("creators");
  expect((await suggestions("mon culture"))[0].kind).toBe("categories");
  expect(await suggestions("hidden")).toEqual([]);
  expect((await publicTopics()).find(k=>k.slug==="mon-history")).toMatchObject({shows:1,episodes:11});
  expect((await publicCreators())[0]).toMatchObject({shows:1,latest:title});
  expect((await publishedShows({featured:true}))[0].id).toBe(show);
  const trends=await activity();
  expect(trends.popular).toBe(true);
  expect(trends.tracks.map(x=>x.id)).toEqual([id]);
  expect((await activity("business")).shows).toEqual([]);
  await client.query("UPDATE listening_history SET last_listened_at=now()-interval '8 days' WHERE user_id=$1",[other]);
  expect((await activity()).shows).toEqual([]);
  await client.query("UPDATE listening_history SET last_listened_at=now() WHERE user_id=$1",[other]);

  const {rows} = await client.query(`INSERT INTO podcasts(creator_id,title,slug,description,status,published_at,cover_image_key,cover_bytes)
    SELECT c.id,CASE i WHEN 1 THEN 'Echo' WHEN 2 THEN 'Echo မန်' WHEN 3 THEN 'Mon Echo'
      ELSE 'ဒုၚ်တၠုၚ် '||i END,'rank-'||i,CASE WHEN i=5 THEN 'Echo' ELSE 'လိက်မန်' END,
      'published',now()-i*interval '1 hour','covers/'||gen_random_uuid()||'.webp',10
    FROM creators c CROSS JOIN generate_series(1,$1::int) i WHERE c.user_id=$2 RETURNING id`,[pageSize+5,other]);
  await client.query(`INSERT INTO podcast_categories SELECT p.id,k.id FROM podcasts p JOIN categories k
    ON k.slug=CASE WHEN p.slug='rank-4' THEN 'mon-history' ELSE 'education' END WHERE p.slug LIKE 'rank-%'`);
  await client.query(`UPDATE creators SET display_name='Echo' WHERE user_id=$1`,[owner]);
  const ranked=[];
  for(let page=1;ranked.length<5 && page<=5;page++) ranked.push(...(await find("echo",{tab:"podcasts",page:String(page)})).results);
  expect(ranked.map(x=>x.item.id)).toEqual([rows[0].id,rows[1].id,rows[2].id,show,rows[4].id]);
  const first=await find("",{tab:"podcasts",sort:"oldest"});
  const remaining=[];
  for(let page=2;page<=Math.ceil(first.total/pageSize);page++) remaining.push(...(await find("",{tab:"podcasts",sort:"oldest",page:String(page)})).results);
  expect(first.results).toHaveLength(pageSize);
  expect(new Set([...first.results,...remaining].map(x=>x.item.id)).size).toBe(pageSize+6);
  expect((await find("",{tab:"podcasts",sort:"newest"})).results[0].item.id).toBe(show);
  expect((await find("",{tab:"podcasts",sort:"alphabetical"})).results[0].item.id).toBe(rows[0].id);
  expect((await recommendations(owner,[])).shows.map(item=>item.id)).toEqual([rows[3].id]);
  expect((await recommendations(null,[])).personal).toBe(false);
  await client.query("UPDATE listening_history SET position_seconds=0 WHERE user_id=$1",[other]);
  expect((await recommendations(other,[])).personal).toBe(false);
  expect((await recommendations(owner,[])).personal).toBe(true);
  await client.query("UPDATE listening_history SET position_seconds=50 WHERE user_id=$1",[other]);
  expect((await recommendations(owner,[rows[3].id])).personal).toBe(false);
  await client.query("UPDATE podcasts SET status='archived',published_at=NULL,archived_at=now() WHERE slug LIKE 'rank-%'");
  expect((await find("echo",{tab:"podcasts"})).total).toBe(1);
  expect(await suggestions("echo မန်")).toEqual([]);
  expect((await recommendations(owner,[])).shows).toEqual([]);
  if (process.env.MEASURE_DISCOVERY==="1") await measure(client,show,owner,other);
}

// The integration runner requires a new database. Keep measurement rows in an uncommitted transaction.
async function measure(client:pg.Client,show:string,owner:string,other:string) {
  await client.query("BEGIN");
  try {
    await client.query(`INSERT INTO podcasts(creator_id,title,slug,description,status,published_at,cover_image_key,cover_bytes)
      SELECT p.creator_id,'ယေန်သၞာၚ်မန် '||i,'bench-'||i,repeat('ဒုၚ်တၠုၚ် မန် ',8),'published',
        now()-i*interval '1 minute','covers/'||gen_random_uuid()||'.webp',100
      FROM podcasts p CROSS JOIN generate_series(1,1000) i WHERE p.id=$1`,[show]);
    await client.query(`INSERT INTO podcast_categories SELECT p.id,k.id FROM podcasts p CROSS JOIN categories k
      WHERE p.slug LIKE 'bench-%' AND k.slug IN ('mon-history','mon-language')`);
    await client.query(`INSERT INTO episodes(podcast_id,title,slug,description,audio_object_key,
      audio_file_size,audio_mime_type,duration_seconds,bitrate_kbps,sample_rate,channels,status,published_at,audio_status)
      SELECT p.id,CASE WHEN i=1 AND p.slug LIKE '%00' THEN 'လိက်မန် Radio' ELSE 'ဘာသာမန် '||i END,
        'episode-'||i,repeat('ယေန်သၞာၚ်မန် ',10),'audio/'||gen_random_uuid()||'.mp3',100,'audio/mpeg',
        100,64,44100,1,'published',now()-i*interval '1 hour','ready'
      FROM podcasts p CROSS JOIN generate_series(1,10) i WHERE p.slug LIKE 'bench-%'`);
    await client.query(`INSERT INTO listening_history(user_id,episode_id,position_seconds,duration_seconds,is_completed,last_listened_at)
      SELECT u,e.id,42,100,false,now()-interval '1 day' FROM episodes e CROSS JOIN unnest($1::text[]) u
      WHERE e.slug='episode-1'`,[[owner,other]]);
    await client.query("ANALYZE podcasts, episodes, listening_history, podcast_categories");
    const q="လိက်မန်";
    for (const [label,statement] of Object.entries({
      ranked:searchStatement(searchSchema.parse({q})), suggestions:suggestionStatement(q),
      common:searchStatement(searchSchema.parse({q:"မန်"})), activity:{text:activitySql,values:[null]},
    })) {
      const times=[];
      for (let i=0;i<4;i++) {
        const plan=(await client.query("EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) "+statement.text,statement.values)).rows[0]["QUERY PLAN"][0];
        if (i) times.push(plan["Execution Time"]);
        if (!i) console.log(label,"indexes",JSON.stringify(plan).match(/"Index Name":"[^"]+"/g));
      }
      console.log(label,"ms",times);
    }
  } finally { await client.query("ROLLBACK"); }
}
