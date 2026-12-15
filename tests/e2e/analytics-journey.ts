import {expect,test,type Page,type APIRequestContext} from "@playwright/test";
import type pg from "pg";

export async function exerciseAnalytics(page:Page,guest:APIRequestContext,db:pg.Client,podcast:string,id:string,title:string,foreign:string) {
  const origin=new URL(page.url()).origin;
  const main=page.getByRole("main");
  const url="/api/studio/analytics/export";
  const events="/api/analytics/events";
  const count=async()=>Number((await db.query("SELECT count(*) n FROM listening_sessions WHERE episode_id=$1 AND qualified_at IS NOT NULL",[id])).rows[0].n);
  expect(await count()).toBe(0);
  expect((await guest.get(url)).status()).toBe(401);
  expect((await guest.post(events,{headers:{origin,"x-listener":"guest"},data:{}})).status()).toBe(403);
  expect((await page.request.get(url+"?episode="+foreign)).status()).toBe(404);
  expect((await page.request.get(url+"?range=custom&from=2026-12-01&to=2026-01-01")).status()).toBe(400);
  await page.goto("/episodes/"+id);
  await page.reload();
  expect(await count()).toBe(0);
  const player=page.getByRole("region",{name:"Audio player",exact:true});
  await player.getByLabel("Sleep timer").first().selectOption("end");
  await player.getByLabel("Playback speed").first().selectOption("2");
  await main.getByRole("button",{name:"Restart "+title}).click();
  await expect.poll(count,{timeout:15000}).toBe(1);
  const result=(await db.query("SELECT active_ms,completed_at,segments FROM listening_sessions WHERE episode_id=$1 AND qualified_at IS NOT NULL",[id])).rows[0];
  expect(result.active_ms).toBeGreaterThanOrEqual(4750);
  expect(result.active_ms).toBeLessThan(5600);
  expect(result.completed_at).toBeTruthy();
  expect(result.segments).toBe(1023);
  expect((await db.query("SELECT 1 FROM listening_events WHERE kind='progress' AND active_ms>12000")).rowCount).toBeGreaterThan(0);
  const csv=await page.request.get(url+"?episode="+id);
  expect(csv.status()).toBe(200);
  expect(csv.headers()["cache-control"]).toContain("no-store");
  expect(await csv.text()).toContain(title);
  expect(await csv.text()).not.toContain(id);
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto("/studio/analytics");
  await expect(main.locator(".report-metrics").first()).toContainText("Qualified plays1");
  await main.getByRole("combobox",{name:"Podcast",exact:true}).selectOption(podcast);
  await main.getByRole("combobox",{name:"Period",exact:true}).selectOption("7");
  await main.getByRole("button",{name:"Apply filters"}).click();
  await expect(page).toHaveURL(/range=7/);
  for(const width of [375,768,1024,1440]) {
    await page.emulateMedia({colorScheme:width===768?"dark":"light"});
    await page.setViewportSize({width,height:900});
    await expect(main.locator(".analytics-plot svg.recharts-surface").first()).toBeVisible();
    await expect(main.locator(".recharts-line-curve").first()).toBeVisible();
    await expect(main.getByRole("group",{name:"Listening hours"}).locator(".recharts-bar-rectangle:visible").first()).toBeVisible();
    if(width===768) {
      const label=main.locator(".analytics-plot svg tspan").first();
      await expect(label).toHaveCSS("fill","rgb(176, 176, 181)");
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if(width!==1024) await page.screenshot({path:test.info().outputPath("report-"+width+".png"),fullPage:true});
  }
  const values=main.locator("figure").first().locator("summary");
  await values.focus();
  await values.press("Enter");
  await expect(main.locator("figure").first().locator("dl")).toBeVisible();
  await page.goto("/studio/analytics/podcasts/"+podcast);
  await expect(main.getByRole("heading",{name:"Podcast analytics"})).toBeVisible();
  await main.locator("tbody").getByRole("link").filter({hasText:title}).click();
  await expect(main).toContainText("Available after five distinct listeners");
  await db.query(`INSERT INTO listening_sessions(id,episode_id,guest_hash,duration_ms,active_ms,elapsed_ms,qualified_at,segments)
    SELECT gen_random_uuid(),$1,repeat(i::text,64),10000,9200,9200,clock_timestamp()+interval '1 second',511
    FROM generate_series(1,4)i`,[id]);
  await page.reload();
  const retention=main.getByRole("group",{name:"Estimated playback retention"});
  await expect(retention.locator("svg.recharts-surface")).toBeVisible();
  await expect(main.locator(".report-metrics")).toContainText("Qualified plays5");
  expect(errors).toEqual([]);

  const session=crypto.randomUUID();
  const sample={session,episode:id,events:[{kind:"start",elapsed:0,sequence:1,position:0,rate:1}]};
  const headers={origin,"x-listener":"guest","x-guest-consent":crypto.randomUUID()};
  expect((await guest.post(events,{headers:{...headers,"sec-gpc":"1"},data:sample})).status()).toBe(403);
  expect((await guest.post(events,{headers,data:sample})).status()).toBe(204);
  expect((await guest.post(events,{headers:{...headers,"x-guest-consent":crypto.randomUUID()},data:sample})).status()).toBe(409);
  const row=(await db.query("SELECT user_id,guest_hash FROM listening_sessions WHERE id=$1",[session])).rows[0];
  expect(row.user_id).toBeNull();
  expect(row.guest_hash).toMatch(/^[a-f0-9]{64}$/);
  const tab=await page.context().browser()!.newPage();
  try {
    const requests:string[]=[];
    await tab.route("**"+events,route=>{
      requests.push(route.request().headers()["x-guest-consent"]);
      return route.fulfill({status:503});
    });
    await tab.goto(origin+"/episodes/"+id);
    await tab.getByRole("button",{name:"Restart "+title}).click();
    const time=()=>tab.locator("audio").evaluate((a:HTMLAudioElement)=>a.currentTime);
    await expect.poll(time).toBeGreaterThan(0.3);
    expect(requests).toHaveLength(0);
    await tab.getByRole("button",{name:"Expand player"}).click();
    const choice=tab.getByRole("checkbox",{name:/Share listening activity/});
    await choice.check();
    await expect.poll(()=>requests.length).toBe(2);
    expect(requests[0]).toMatch(/^[a-f0-9-]{36}$/);
    const at=await time();
    await expect.poll(time).toBeGreaterThan(at+0.3);
    await choice.uncheck();
    await expect(choice).not.toBeChecked();
  } finally { await tab.close(); }
}
