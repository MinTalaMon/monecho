import {checkAdmin} from "./admin";
import {checkAnalytics} from "./analytics";
import {checkCommunity} from "./community";
import { checkDiscovery } from "./discovery";
import { randomUUID } from "node:crypto";
import type pg from "pg";
import { expect } from "vitest";
import { changeHistory, historyPage, lookupTracks } from "../../lib/history";

export async function checkHistory(client:pg.Client,owner:string,other:string,show:string) {
  // Dedicated test database only. Set publication flags explicitly to isolate SQL invariants.
  await client.query(`UPDATE podcasts SET status='published',published_at=now(),description='Fixture',
    cover_image_key=$2,cover_bytes=10 WHERE id=$1`,[show,"covers/"+randomUUID()+".webp"]);
  const {rows} = await client.query(`UPDATE episodes SET audio_object_key='audio/'||gen_random_uuid()||'.mp3',
    audio_file_size=100,audio_mime_type='audio/mpeg',duration_seconds=100,bitrate_kbps=64,sample_rate=44100,
    channels=1,status='published',published_at=now(),audio_status='ready' WHERE podcast_id=$1 RETURNING id`,[show]);
  const start = Date.now()-5000;
  const id=rows[0].id;
  const event={at:start,position:20,ended:false};
  await expect(changeHistory(owner,id,{...event,position:-2})).rejects.toMatchObject({status:422});
  await expect(changeHistory(owner,id,{...event,position:101})).rejects.toMatchObject({status:422});
  for (const [i,item] of rows.entries()) await changeHistory(owner,item.id,{...event,at:start+i});
  await changeHistory(owner,id,{...event,at:start+100,position:95});
  expect(await changeHistory(owner,id,{...event,at:start+50})).toEqual({saved:false});
  expect((await historyPage(owner,1,false))[0].progress).toMatchObject({position:95,completed:true});
  expect((await historyPage(owner,2,false))).toHaveLength(1);
  expect((await historyPage(owner,1,true))).toHaveLength(10);
  expect(await historyPage(other,1,false)).toHaveLength(0);
  expect((await lookupTracks(null,[id]))[0].progress).toBeNull();
  await changeHistory(other,id,{...event,position:50});
  await checkDiscovery(client,owner,other,show,id);
  await checkAnalytics(client,owner,other,show,id);
  await checkAdmin(client,owner,other,show,id);
  await changeHistory(owner,id);
  expect(await changeHistory(owner,id,event)).toEqual({saved:false});
  expect((await lookupTracks(owner,[id]))[0].progress).toBeNull();
  await changeHistory(owner);
  expect(await historyPage(owner,1,false)).toHaveLength(0);
  expect((await historyPage(other,1,false))[0].progress?.position).toBe(50);
  await checkCommunity(client,owner,other,show,id,rows[1].id);
  expect(await historyPage(other,1,false)).toHaveLength(0);
  expect((await client.query("SELECT is_featured,featured_at,featured_order FROM podcasts WHERE id=$1",[show])).rows[0])
    .toEqual({is_featured:false,featured_at:null,featured_order:null});
  await expect(changeHistory(other,id,{...event,at:Date.now()})).rejects.toMatchObject({status:404});
}
