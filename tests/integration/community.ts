import {report as analyticsReport} from "../../lib/analytics/report";
import {filters} from "../../lib/analytics/filters";
import {randomUUID} from "node:crypto";
import {expect} from "vitest";
import type pg from "pg";
import {commandSchema} from "../../lib/community/schema";
import {mutate,engagement} from "../../lib/community/service";
import {notifications} from "../../lib/community/notifications";
import {lists,entries} from "../../lib/community/playlists";
import {following,libraryEpisodes,studioCommunity} from "../../lib/community/library";
import {discussion,studioComments} from "../../lib/community/comments";

export async function checkCommunity(client:pg.Client,owner:string,other:string,show:string,episode:string,second:string) {
  const act=(actor:string,action:string,fields:object={})=>mutate({id:actor,role:"creator"},commandSchema.parse({action,...fields}));
  const listen=(action:string,fields?:object)=>act(other,action,fields);
  const add=async(action:string,fields:object)=>{
    const result=await listen(action,fields);
    if(!("id" in result) || typeof result.id!=="string") throw new Error("Missing ID");
    return result.id;
  };
  for(const action of ["follow","like","save"]) {
    const id=action==="follow"?show:episode;
    await Promise.all(Array.from({length:4},()=>listen(action,{id,active:true})));
  }
  const snapshot=()=>analyticsReport(owner,filters({podcast:show}));
  expect((await snapshot()).current).toMatchObject({gained:1,lost:0,net:1});
  await Promise.all([false,false].map(active=>listen("follow",{id:show,active})));
  expect((await snapshot()).current).toMatchObject({gained:1,lost:1,net:0});
  await listen("follow",{id:show,active:true});
  expect((await snapshot()).totals).toMatchObject({followers:1,likes:1,saves:1});
  const stats=await engagement(other,[show],[episode]);
  expect(stats.shows[0]).toMatchObject({count:1,active:true});
  expect(stats.episodes[0]).toMatchObject({count:1,active:true,saved:true});
  expect((await engagement(owner,[],[episode])).episodes[0]).toMatchObject({count:1,active:false,saved:false});
  expect((await following(other,"",1,true)).items[0].show.id).toBe(show);
  for(const kind of ["saved","liked"] as const) {
    expect((await libraryEpisodes(other,kind)).items).toHaveLength(1);
    expect((await libraryEpisodes(owner,kind)).items).toHaveLength(0);
  }
  // More than one publication batch. Use disposable followers.
  await client.query(`INSERT INTO "user"(id,name,email,"emailVerified")
    SELECT 'batch-'||i,'Listener '||i,'batch-'||i||'@example.test',true FROM generate_series(1,101) i`);
  await client.query(`INSERT INTO podcast_follows(user_id,podcast_id) SELECT 'batch-'||i,$1 FROM generate_series(1,101) i`,[show]);
  const release=(await client.query(`INSERT INTO episodes(podcast_id,title,slug,description,audio_object_key,
    audio_file_size,audio_mime_type,duration_seconds,bitrate_kbps,sample_rate,channels,status,published_at,audio_status)
    VALUES($1,'Release','new-release','Sample','audio/'||gen_random_uuid()||'.mp3',100,'audio/mpeg',100,64,44100,1,
    'published',now(),'ready') RETURNING id`,[show])).rows[0].id;
  await client.query("UPDATE episodes SET status='published',title='Edited release' WHERE id=$1",[release]);
  expect((await libraryEpisodes(other,"feed")).items.map(x=>x.id)).toEqual([release]);
  expect((await client.query("SELECT count(*)::int AS n FROM notifications WHERE episode_id=$1",[release])).rows[0].n).toBe(100);
  const delayed=(await client.query(`SELECT user_id FROM podcast_follows WHERE podcast_id=$1 AND user_id LIKE 'batch-%'
    AND NOT EXISTS(SELECT 1 FROM notifications WHERE recipient_id=user_id AND episode_id=$2) LIMIT 1`,[show,release])).rows[0].user_id;
  await Promise.all([notifications(delayed),notifications(delayed)]);
  expect((await notifications(delayed)).unread).toBe(1);
  await client.query("UPDATE episodes SET status='draft',published_at=NULL WHERE id=$1",[release]);
  expect((await notifications(delayed)).unread).toBe(0);
  await client.query("UPDATE episodes SET status='published',published_at=now() WHERE id=$1",[release]);
  expect((await notifications(delayed)).unread).toBe(1);
  expect((await notifications(other,1)).unread).toBe(1);
  expect((await notifications(other,1)).unread).toBe(1);
  const event=(await notifications(other,1)).items[0];
  await expect(act(owner,"dismiss",{id:event.id})).rejects.toMatchObject({status:404});
  await listen("read",{id:event.id});
  expect((await notifications(other)).unread).toBe(0);
  await listen("dismiss",{id:event.id});
  expect((await notifications(other,1)).items).toEqual([]);
  const message={id:episode,content:"ဘာသာမန် <script>alert(1)</script>",requestId:randomUUID()};
  const root=await add("comment",message);
  await listen("comment",message);
  expect((await notifications(owner,1)).unread).toBe(2);
  await expect(act(owner,"editComment",{id:root,content:"no"})).rejects.toMatchObject({status:404});
  await expect(act(owner,"deleteComment",{id:root})).rejects.toMatchObject({status:404});
  await expect(listen("hide",{id:root})).rejects.toMatchObject({status:403});
  await expect(client.query(`INSERT INTO comments(user_id,episode_id,request_id,parent_id,content)
    VALUES($1,$2,$3,$4,'Invalid cross-episode reply')`,[other,second,randomUUID(),root])).rejects.toMatchObject({code:"23503"});
  await listen("editComment",{id:root,content:"မန်"});
  await act(owner,"hide",{id:root});
  expect((await discussion(episode,null,1,false)).total).toBe(0);
  expect((await studioComments(owner,1,show,episode))[0].restorable).toBe(true);
  expect(await studioComments(other,1)).toEqual([]);
  await expect(listen("comment",{...message,parent:root,requestId:randomUUID()})).rejects.toMatchObject({status:404});
  await act(owner,"restore",{id:root});
  const reply=await act(owner,"comment",{...message,parent:root,requestId:randomUUID()});
  if(!("id" in reply)) throw new Error("Missing reply");
  await add("comment",{...message,parent:reply.id,requestId:randomUUID()});
  expect((await discussion(episode,null,1,true)).replies.map(x=>x.parent)).toEqual([root,root]);
  expect((await notifications(other,1)).items.map(x=>x.type)).toContain("reply");
  expect(await studioCommunity(owner)).toMatchObject({followers:102,likes:1,comments:3});
  const report={id:root,target:"comment",reason:"Spam",description:""};
  const attempts=await Promise.allSettled([act(owner,"report",report),act(owner,"report",report)]);
  expect(attempts.filter(x=>x.status==="fulfilled")).toHaveLength(1);
  expect((await discussion(episode,null,1,false)).total).toBe(3);
  const creator=(await client.query("SELECT creator_id FROM podcasts WHERE id=$1",[show])).rows[0].creator_id;
  for(const [target,id] of [["episode",episode],["podcast",show],["creator",creator]])
    await act(owner,"report",{...report,target,id});
  await client.query("UPDATE community_limits SET started=now(),requests=5 WHERE user_id=$1 AND family='reports'",[owner]);
  await expect(act(owner,"report",report)).rejects.toMatchObject({status:429});
  await client.query("UPDATE community_limits SET started=now(),requests=12 WHERE user_id=$1 AND family='comments'",[other]);
  await expect(listen("comment",{...message,requestId:randomUUID()})).rejects.toMatchObject({status:429});
  await client.query("UPDATE community_limits SET started=now()-interval '2 minutes' WHERE user_id=$1 AND family='comments'",[other]);
  await listen("deleteComment",{id:root});
  const thread=await discussion(episode,null,1,false);
  expect(thread.roots[0]).toMatchObject({content:"",name:null,status:"deleted"});
  expect(thread.replies).toHaveLength(2);
  await client.query("UPDATE comments SET status='removed' WHERE id=$1",[reply.id]);
  await expect(act(owner,"restore",{id:reply.id})).rejects.toMatchObject({status:404});
  await listen("readAll");
  expect((await notifications(other)).unread).toBe(0);

  const id=await add("createList",{title:"မန်",description:""});
  await listen("editList",{id,title:"Edited",description:"test"});
  expect(await lists(owner,1,id)).toEqual([]);
  await expect(act(owner,"deleteList",{id})).rejects.toMatchObject({status:404});
  await listen("addEntry",{id,episode});
  await expect(listen("addEntry",{id,episode})).rejects.toMatchObject({status:409});
  await listen("addEntry",{id,episode:second});
  const items=await entries(other,id);
  await listen("moveEntry",{id,entry:items[1].entry,direction:-1});
  expect((await entries(other,id)).map(row=>row.item?.id)).toEqual([second,episode]);
  await listen("removeEntry",{id,entry:items[1].entry});
  await client.query("UPDATE podcasts SET status='draft',published_at=NULL WHERE id=$1",[show]);
  expect((await entries(other,id))[0].item).toBeUndefined();
  expect((await lists(other,1,id))[0]).toMatchObject({available:0,seconds:0});
  expect((await notifications(owner,1)).items).toEqual([]);
  expect((await following(other,"",1,false)).items).toEqual([]);
  expect((await libraryEpisodes(other,"saved")).items).toEqual([]);
  await expect(listen("like",{id:episode,active:true})).rejects.toMatchObject({status:404});
  await expect(listen("comment",{...message,requestId:randomUUID()})).rejects.toMatchObject({status:404});
  await listen("deleteList",{id});
  expect(await lists(other)).toEqual([]);
}
