import { randomUUID } from "node:crypto";
import type pg from "pg";
import { expect,vi } from "vitest";
import { saveEpisode, episodeStatus } from "../../lib/episode-management";
import { ownedEpisodes, publishedEpisodes } from "../../lib/episodes";
import { beginUpload } from "../../lib/audio-uploads";
import { cleanAudio } from "../../lib/media-cleanup";
import * as storage from "../../lib/storage";
import { checkHistory } from "./history";

export async function checkEpisodeTransactions(client: pg.Client, owner: string, other: string, show: string) {
  const form = new FormData();
  form.set("podcast",show);
  form.set("title","ဘာသာမန်");
  form.set("description","ယေန်သၞာၚ်မန်");
  form.set("audio_status","ready");
  form.set("status","published");
  await expect(saveEpisode(other,undefined,form)).rejects.toMatchObject({status:404});
  const id = await saveEpisode(owner,undefined,form);
  await expect(episodeStatus(owner,id,"publish")).rejects.toMatchObject({status:422});
  await expect(episodeStatus(other,id,"archive")).rejects.toMatchObject({status:404});
  for (let i=0; i<10; i++) await saveEpisode(owner,undefined,form);
  const first = await ownedEpisodes(owner,{podcast:show});
  expect(first).toHaveLength(11);
  expect(first[0]).toMatchObject({status:"draft",audio:"pending"});
  expect(await ownedEpisodes(owner,{podcast:show,page:2})).toEqual(first.slice(10));
  expect(await ownedEpisodes(other)).toHaveLength(0);
  expect(await publishedEpisodes()).toHaveLength(0);
  const staged = "incoming/"+randomUUID()+".mp3";
  const delivery = "audio/"+randomUUID()+".mp3";
  await client.query(`INSERT INTO audio_uploads(episode_id,staging_key,delivery_key,created_at,expires_at,expected_size)
    VALUES($1,$2,$3,now()-interval '2 hours',now()-interval '90 minutes',123)`,[id,staged,delivery]);
  const remove = vi.spyOn(storage,"removeObject").mockResolvedValue(undefined);
  try {
    await cleanAudio();
    await cleanAudio();
    expect(remove.mock.calls).toEqual([[staged],[delivery]]);
    expect((await ownedEpisodes(owner,{id}))[0].audio).toBe("failed");
  } finally { remove.mockRestore(); }
  await client.query(`INSERT INTO audio_uploads(episode_id,staging_key,delivery_key,expires_at,expected_size,state)
    SELECT $1,'incoming/'||gen_random_uuid()||'.mp3','audio/'||gen_random_uuid()||'.mp3',
      now()+interval '10 minutes',123,'failed' FROM generate_series(1,10)`,[id]);
  form.set("name","test.mp3");
  form.set("size","123");
  form.set("type","audio/mpeg");
  await expect(beginUpload(owner,id,form)).rejects.toMatchObject({status:429});
  await checkHistory(client,owner,other,show);
}
