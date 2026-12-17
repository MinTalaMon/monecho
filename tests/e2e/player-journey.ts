import { expect, test, type Page, type APIRequestContext } from "@playwright/test";
import { silentMP3 } from "../mp3";

export async function exercisePlayer(page:Page, guest:APIRequestContext, podcast:string, showPath:string, id:string, title:string) {
  const origin=new URL(page.url()).origin;
  const api=page.request;
  const history="/api/listening-history";
  const headers={origin};
  const detail="/episodes/"+id;
  const main=page.getByRole("main");
  const player=page.getByRole("region",{name:"Audio player",exact:true});
  const button=(name:string)=>player.getByRole("button",{name,exact:true});
  const audio=page.locator("audio[data-listener]");
  const position=()=>audio.evaluate((a:HTMLAudioElement)=>a.currentTime);
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  const ctx=page.context();
  const browser=ctx.browser()!;
  const read=async()=> (await (await api.get(history)).json()).items;
  expect((await guest.get(history)).status()).toBe(401);
  expect((await api.put(history+"/"+id,{headers,data:{position:120,at:Date.now()}})).status()).toBe(422);
  expect((await api.put(history+"/"+id,{headers,data:{position:2,at:Date.now(),user_id:"other"}})).status()).toBe(400);
  expect((await api.delete(history,{headers:{origin:"https://elsewhere.invalid"}})).status()).toBe(403);

  async function publish(name:string) {
    const response=await api.post("/api/episodes",{headers,multipart:{title:name,podcast,description:"Mon voices"}});
    expect(response.status()).toBe(201);
    const episode=(await response.json()).id;
    const url="/api/episodes/"+episode;
    const post=(multipart:Record<string,string>)=>api.post(url,{headers,multipart});
    const mp3=Buffer.concat(Array(6).fill(silentMP3()));
    const signed=await post({action:"upload",name:"episode.mp3",size:String(mp3.length),type:"audio/mpeg"});
    expect(signed.status()).toBe(200);
    const ticket=await signed.json();
    const transfer=await api.put(ticket.url,{headers:{"Content-Type":"audio/mpeg","If-None-Match":"*"},data:mp3});
    expect(transfer.status()).toBe(200);
    expect((await post({action:"complete",upload:ticket.upload})).status()).toBe(200);
    expect((await post({action:"publish"})).status()).toBe(200);
    return episode;
  }

  const next=await publish("Long conversation");
  const evening=await publish("Evening stories");
  await page.addInitScript(()=>{
    const session=navigator.mediaSession;
    if (!session) return;
    const set=session.setActionHandler.bind(session);
    session.setActionHandler=(action,handler)=>{
      set(action,handler);
      if (handler) window.addEventListener("test-media-"+action,()=>handler({action}));
    };
  });
  let failedAnalytics=0;
  await page.route("**/api/analytics/events",route=>{
    failedAnalytics++;
    return route.fulfill({status:503});
  });
  await page.goto("/search?tab=episodes&q="+encodeURIComponent(title));
  await expect(page.locator("audio")).toHaveCount(1);
  await expect(audio).not.toHaveAttribute("src",/.+/);
  await main.getByRole("button",{name:"Play "+title,exact:true}).click();
  await expect.poll(position).toBeGreaterThan(0);
  await expect.poll(()=>failedAnalytics).toBeGreaterThan(0);
  const beforeFailure=await position();
  await expect.poll(position).toBeGreaterThan(beforeFailure);
  await page.unroute("**/api/analytics/events");
  const handle=await audio.elementHandle();
  await main.locator(".episode-row").getByRole("link").click();
  await expect(page).toHaveURL(origin+detail);
  await expect(main.getByRole("button",{name:"Pause "+title,exact:true})).toBeVisible();
  expect(await handle!.evaluate(a=>a.isConnected)).toBe(true);
  await page.getByRole("navigation",{name:"Sidebar"}).getByText("Explore",{exact:true}).click();
  await expect(page).toHaveURL(/\/explore$/);
  expect(await handle!.evaluate(a=>a.isConnected)).toBe(true);
  await expect(main.getByRole("button",{name:"Pause "+title,exact:true})).toBeVisible();
  await page.screenshot({path:test.info().outputPath("listening.png")});
  await page.evaluate(()=>window.dispatchEvent(new Event("test-media-pause")));
  await expect.poll(()=>audio.evaluate((a:HTMLAudioElement)=>a.paused)).toBe(true);
  const timeline=player.getByRole("slider",{name:"Playback position"});
  await timeline.focus();
  await timeline.press("Home");
  for(let n=0;n<4;n++) await timeline.press("PageUp");
  await expect.poll(position).toBeGreaterThan(3);
  await expect.poll(async()=> (await read()).find((row:{id:string})=>row.id===id)?.progress.position).toBeGreaterThan(3);
  await player.getByLabel("Playback speed").first().selectOption("1.5");
  await button("Mute").click();
  await expect.poll(()=>audio.evaluate((a:HTMLAudioElement)=>[a.muted,a.playbackRate])).toEqual([true,1.5]);
  await page.getByRole("navigation",{name:"Sidebar"}).getByText("Home",{exact:true}).click();
  await expect(main.getByRole("heading",{name:"Continue listening"})).toBeVisible();
  await page.reload();
  await expect(player.locator(".episode-info")).toContainText(title);
  expect(await audio.evaluate((a:HTMLAudioElement)=>[a.paused,a.muted,a.playbackRate])).toEqual([true,true,1.5]);
  await button("Play").click();
  await expect.poll(position).toBeGreaterThan(3);
  await button("Pause").click();
  const other=await browser.newContext({storageState:{cookies:await ctx.cookies(),origins:[]}});
  try {
    const tab=await other.newPage();
    await tab.goto(origin+"/library/history");
    await tab.getByRole("main").getByRole("button",{name:"Resume "+title}).click();
    await expect.poll(()=>tab.locator("audio").evaluate((a:HTMLAudioElement)=>a.currentTime)).toBeGreaterThan(3);
    await tab.getByRole("region",{name:"Audio player"}).getByRole("button",{name:"Pause",exact:true}).click();
  } finally { await other.close(); }

  await page.goto(showPath);
  await main.getByRole("button",{name:"Add to queue Evening stories"}).click();
  await main.getByRole("button",{name:"Play next Long conversation"}).click();
  await button("Open queue").click();
  const dialog=page.getByRole("dialog");
  await expect(dialog.locator(".queue-title strong")).toHaveText([title,"Long conversation","Evening stories"]);
  await dialog.getByLabel("Move up Evening stories").click();
  await expect(dialog.locator(".queue-title strong")).toHaveText([title,"Evening stories","Long conversation"]);
  await dialog.getByLabel("Remove Evening stories").click();
  await page.keyboard.press("Escape");
  await button("Next episode").click();
  await expect(player.locator(".episode-info")).toContainText("Long conversation");
  await expect.poll(position).toBeGreaterThan(0);
  let writes=0;
  await page.route("**/api/listening-history/"+next, route=>{
    writes++;
    return writes===1 ? route.fulfill({status:503}) : route.continue();
  });
  await expect(player.getByText("Couldn’t sync progress.",{exact:false})).toBeVisible({timeout:21000});
  expect(writes).toBe(1);
  const uninterrupted=await position();
  await expect.poll(position).toBeGreaterThan(uninterrupted);
  await button("Retry sync").click();
  await expect.poll(()=>writes).toBe(2);
  await expect.poll(async()=> (await read()).some((row:{id:string})=>row.id===next)).toBe(true);
  await page.unroute("**/api/listening-history/"+next);
  await timeline.press("Home");
  await button("Forward 30 seconds").click();
  await expect.poll(position).toBeGreaterThan(29);
  await button("Back 15 seconds").click();
  await expect.poll(position).toBeLessThan(23);
  await button("Pause").click();
  await button("Unmute").click();
  await player.getByRole("slider",{name:"Volume"}).press("Home");
  await expect.poll(()=>audio.evaluate((a:HTMLAudioElement)=>a.volume)).toBe(0);
  expect(await page.evaluate(()=>navigator.mediaSession?.metadata?.title)).toBe("Long conversation");
  await button("Previous episode").click();
  await expect.poll(position).toBeGreaterThan(0);
  const sleep=player.getByLabel("Sleep timer").first();
  await sleep.selectOption("end");
  await timeline.press("End");
  await expect.poll(()=>audio.evaluate((a:HTMLAudioElement)=>a.ended)).toBe(true);
  await expect(player).toContainText(title);
  await expect(sleep).toHaveValue("off");
  // An unavailable upcoming entry is skipped automatically after a bounded retry.
  await main.getByRole("button",{name:"Play next Evening stories"}).click();
  const removed=await api.post("/api/episodes/"+evening,{headers,multipart:{action:"unpublish"}});
  expect(removed.status()).toBe(200);
  await button("Play").click();
  await expect.poll(position).toBeGreaterThan(0);
  await timeline.press("End");
  await expect(player.locator(".episode-info")).toContainText("Long conversation");
  await expect.poll(()=>audio.evaluate((a:HTMLAudioElement)=>!a.paused && a.currentTime>0 && a.readyState>=2)).toBe(true);
  await button("Pause").click();
  await button("Open queue").click();
  await dialog.getByRole("button",{name:"Clear queue"}).click();
  await expect(dialog.locator(".queue-item")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await page.goto("/library/history");
  await expect(main.getByText("Completed",{exact:true})).toBeVisible();
  await main.getByLabel("Remove from history "+title).click();
  await expect.poll(async()=> (await read()).length).toBe(1);
  page.once("dialog",d=>d.accept());
  await main.getByRole("button",{name:"Clear history"}).click();
  await expect.poll(async()=> (await read()).length).toBe(0);

  const mobile=await browser.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true});
  try {
    const phone=await mobile.newPage();
    await phone.clock.install();
    await phone.addInitScript(()=>Object.defineProperty(navigator,"mediaSession",{value:undefined}));
    let requests=0;
    await phone.route("**/api/episodes/*/playback",route=>{
      requests++;
      return requests===1 ? route.fulfill({status:403}) : route.continue();
    });
    await phone.goto(origin+"/episodes/"+next);
    const mini=phone.getByRole("region",{name:"Audio player"});
    const media=phone.locator("audio");
    const time=()=>media.evaluate((a:HTMLAudioElement)=>a.currentTime);
    await phone.getByRole("main").getByRole("button",{name:"Play Long conversation",exact:true}).tap();
    await expect.poll(time).toBeGreaterThan(0);
    expect(requests).toBeGreaterThanOrEqual(2);
    await mini.getByRole("button",{name:"Expand player"}).tap();
    const full=phone.getByRole("dialog");
    await expect(full).toContainText("Long conversation");
    await phone.screenshot({path:test.info().outputPath("phone.png")});
    await full.getByLabel("Forward 30 seconds").tap();
    await expect.poll(time).toBeGreaterThan(29);
    await full.getByRole("button",{name:"Pause",exact:true}).tap();
    await full.getByLabel("Close player").tap();
    expect(await phone.evaluate(()=>document.documentElement.scrollWidth)).toBe(375);
    await phone.goto(origin+"/");
    await expect(phone.getByRole("heading",{name:"Continue listening"})).toBeVisible();
    await expect.poll(()=>media.evaluate((a:HTMLAudioElement)=>a.paused)).toBe(true);
    await mini.getByRole("button",{name:"Play",exact:true}).tap();
    await expect.poll(time).toBeGreaterThan(29);
    await mini.getByRole("button",{name:"Expand player"}).tap();
    await full.getByLabel("Sleep timer").selectOption("5");
    await phone.clock.fastForward(301000);
    await expect.poll(()=>media.evaluate((a:HTMLAudioElement)=>a.paused)).toBe(true);
    await expect(full.getByLabel("Sleep timer")).toHaveValue("off");
    await full.getByLabel("Close player").tap();
    await phone.unroute("**/api/episodes/*/playback");
    let failed=0;
    await phone.route("**/api/episodes/*/playback",route=>{
      failed++;
      return route.abort("internetdisconnected");
    });
    await phone.reload();
    await expect(mini).toContainText("Long conversation");
    await mini.getByRole("button",{name:"Play",exact:true}).tap();
    await expect(mini.getByRole("button",{name:"Retry playback"})).toBeVisible();
    expect(failed).toBe(2);
    await phone.unroute("**/api/episodes/*/playback");
    await mini.getByRole("button",{name:"Retry playback"}).tap();
    await expect.poll(time).toBeGreaterThan(29);
    expect((await read()).length).toBe(0);
  } finally { await mobile.close(); }
  // Hold the first grant until the listener has selected a different episode.
  const slow=await browser.newContext();
  try {
    const tab=await slow.newPage();
    const first="**/api/episodes/"+id+"/playback";
    let held=false;
    let release!:()=>void;
    const gate=new Promise<void>(resolve=>{ release=resolve; });
    await tab.route(first,async route=>{
      held=true;
      await gate;
      await route.continue();
    });
    try {
      await tab.goto(origin+showPath);
      const list=tab.locator("main .episode-row");
      await list.getByRole("button",{name:"Play "+title,exact:true}).click();
      await expect.poll(()=>held).toBe(true);
      await expect(tab.locator(".player")).toContainText(/Loading audio|Buffering/);
      await list.getByRole("button",{name:"Play Long conversation",exact:true}).click();
    } finally {release();}
    const current=tab.locator("audio[data-listener]");
    await expect(current).toHaveCount(1);
    await expect.poll(()=>current.evaluate((a:HTMLAudioElement)=>a.currentTime)).toBeGreaterThan(0);
    await expect(current).toHaveAttribute("src","/api/episodes/"+next+"/playback");
    await expect(tab.locator(".player")).toContainText("Long conversation");
  } finally {await slow.close();}
  expect(errors).toEqual([]);
}
