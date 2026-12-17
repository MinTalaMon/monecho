import {exerciseAnalytics} from "./analytics-journey";
import {exerciseCommunity} from "./community-journey";
import { expect, type Page, type APIRequestContext } from "@playwright/test";
import type pg from "pg";
import { silentMP3 } from "../mp3";
import { exercisePlayer } from "./player-journey";

export async function exerciseEpisodes(page:Page, guest:APIRequestContext, db:pg.Client, podcast:string, showPath:string, other:string) {
  const headers = { origin:new URL(page.url()).origin };
  const api = page.request;
  const main = page.getByRole("main");
  const data = { title:"Private draft", description:"Draft", podcast };
  const post = (path:string, multipart:Record<string,string>) => api.post(path,{headers,multipart});
  const create = "/api/episodes";
  expect((await guest.post(create,{headers,multipart:data})).status()).toBe(401);
  expect((await post(create,{...data,podcast:other})).status()).toBe(404);
  const foreign = (await db.query("INSERT INTO episodes(podcast_id,title,slug) VALUES ($1,'Private','private') RETURNING id",[other])).rows[0].id;
  expect((await post(create+"/"+foreign,data)).status()).toBe(404);
  expect((await post(create+"/"+foreign,{action:"archive"})).status()).toBe(404);
  await page.goto("/studio/episodes/"+foreign+"/edit");
  await expect(page.getByText("This page could not be found.",{exact:true})).toBeVisible();
  async function responsive() {
    for (const width of [375,768,1024,1440]) {
      await page.setViewportSize({width,height:900});
      expect(await page.evaluate(() => document.documentElement.scrollWidth),page.url()).toBeLessThanOrEqual(width);
    }
  }
  await page.goto("/studio/podcasts/"+podcast+"/episodes/create");
  await responsive();
  const title = "လိက်ပတ်မန်";
  await page.getByLabel("Episode title").fill(title);
  await page.getByLabel("Episode description").fill("ယေန်သၞာၚ်မန်");
  await page.getByLabel("Episode number").fill("2");
  await page.getByLabel("Season number").fill("1");
  await main.getByRole("button",{name:"Save draft"}).click();
  await expect(main.getByText("Episode saved.")).toBeVisible();
  const row = async () => (await db.query("SELECT * FROM episodes WHERE podcast_id=$1 AND title=$2",[podcast,title])).rows[0];
  const draft = await row();
  expect(draft).toMatchObject({status:"draft",audio_status:"pending",episode_number:2,season_number:1});
  await expect(main.locator("article img")).toHaveAttribute("src",new RegExp("/api/artwork/"+podcast));
  const path = create+"/"+draft.id;
  const playback = path+"/playback";
  const art = path+"/artwork";
  const detail = "/episodes/"+draft.id;
  const edit = "/studio"+detail+"/edit";
  const action = (action:string,more:Record<string,string>={}) => post(path,{action,...more});
  const proposed = { name:"song.mp3",size:String(silentMP3().length),type:"audio/mpeg" };
  expect((await action("publish")).status()).toBe(422);
  expect((await action("upload",{...proposed,size:String(101*1024*1024)})).status()).toBe(413);
  expect((await action("upload",{...proposed,type:"video/mp4"})).status()).toBe(415);
  const begin = async (size:number) => {
    const response = await action("upload",{...proposed,size:String(size)});
    expect(response.status()).toBe(200);
    const ticket = await response.json();
    expect(new URL(ticket.url).origin).toBe("http://127.0.0.1:3181");
    return ticket;
  };
  const put = async (url:string,bytes:Buffer,status=200) => {
    const uploaded = await api.put(url,{data:bytes,headers:{"Content-Type":"audio/mpeg","If-None-Match":"*"}});
    expect(uploaded.status()).toBe(status);
  };
  const missing = await begin(100);
  expect((await action("complete",{upload:missing.upload})).status()).toBe(503);
  const expired = await begin(12);
  await db.query("UPDATE audio_uploads SET created_at=now()-interval '11 minutes',expires_at=now()-interval '1 minute' WHERE id=$1",[expired.upload]);
  expect((await action("complete",{upload:expired.upload})).status()).toBe(410);
  const mismatch = await begin(32);
  await put(mismatch.url,Buffer.alloc(16));
  expect((await action("complete",{upload:mismatch.upload})).status()).toBe(422);
  const invalid = async () => {
    const ticket = await begin(16);
    await put(ticket.url,Buffer.alloc(16));
    expect((await action("complete",{upload:ticket.upload})).status()).toBe(422);
  };
  await invalid();
  expect((await row()).audio_status).toBe("failed");
  expect((await action("publish")).status()).toBe(422);
  await page.goto(edit);
  await expect(page.getByLabel("Episode description")).toBeEditable();
  await page.getByLabel("Episode description").fill("လိက်မန်");
  await expect(page.getByLabel("Episode description")).toHaveValue("လိက်မန်");
  await page.getByLabel("Episode artwork (optional)").setInputFiles("tests/fixtures/2.webp");
  await page.getByLabel("Audio file").setInputFiles({name:"example.mp3",mimeType:"audio/mpeg",buffer:silentMP3()});
  const staging = "http://127.0.0.1:3181/in-memory-test-only/incoming/**";
  await page.route(staging,async route => {
    await main.getByRole("button",{name:"Cancel upload"}).click();
    await route.abort().catch(() => {});
  },{times:1});
  await main.getByRole("button",{name:"Save draft"}).click();
  await expect(main.getByRole("alert")).toContainText("Upload cancelled");
  expect((await row()).audio_status).toBe("failed");
  const transfer = page.waitForRequest(r=>r.method()==="PUT" && r.url().startsWith("http://127.0.0.1:3181/in-memory-test-only/incoming/"));
  await main.getByRole("button",{name:"Save draft"}).click();
  await transfer;
  await expect(main.getByText("Episode saved.")).toBeVisible({timeout:15000});
  const saved = await row();
  expect(saved).toMatchObject({description:"လိက်မန်",audio_status:"ready",audio_file_size:83200,duration_seconds:10,bitrate_kbps:64});
  expect((await guest.get(detail)).status()).toBe(404);
  expect((await guest.get(playback)).status()).toBe(404);
  expect((await guest.get(art)).status()).toBe(404);
  expect((await api.get(playback)).status()).toBe(404);
  expect((await api.get(playback+"?preview=1")).status()).toBe(200);
  const upload = (await db.query("SELECT id FROM audio_uploads WHERE episode_id=$1 AND state='ready'",[draft.id])).rows[0].id;
  expect((await action("complete",{upload})).status()).toBe(200);
  expect((await post(create+"/"+foreign,{action:"complete",upload})).status()).toBe(404);
  await invalid();
  expect((await row()).audio_object_key).toBe(saved.audio_object_key);
  expect((await row()).audio_status).toBe("ready");
  const replacement = await begin(83200);
  await put(replacement.url,silentMP3());
  expect((await action("complete",{upload:replacement.upload})).status()).toBe(200);
  await put(replacement.url,Buffer.alloc(83200),412);
  expect((await row()).audio_object_key).not.toBe(saved.audio_object_key);
  expect((await db.query("SELECT delivery_removed FROM audio_uploads WHERE id=$1",[upload])).rows[0].delivery_removed).toBe(true);
  await page.reload();
  page.once("dialog",dialog=>dialog.accept());
  await main.getByRole("button",{name:"Publish",exact:true}).click();
  await expect(main.getByRole("button",{name:"Unpublish"})).toBeVisible();
  expect((await action("upload",proposed)).status()).toBe(409);
  const segment = await guest.get(playback,{headers:{Range:"bytes=208-415"}});
  expect(segment.status()).toBe(206);
  expect(segment.headers()["content-type"]).toBe("audio/mpeg");
  expect(segment.headers()["content-range"]).toBe("bytes 208-415/83200");
  expect((await segment.body()).equals(silentMP3().subarray(208,416))).toBe(true);
  expect((await guest.get(art)).status()).toBe(200);
  const html = await (await guest.get(detail)).text();
  expect(html).toContain(title);
  expect(html).not.toContain((await row()).audio_object_key);
  await page.goto(detail);
  await responsive();
  const structured=await page.locator('script[type="application/ld+json"]').first().textContent();
  expect(JSON.parse(structured??"{}")).toMatchObject({"@type":"PodcastEpisode",inLanguage:"mnw",name:title});
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href",headers.origin+detail);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content",new RegExp(title));
  expect(await (await guest.get("/sitemap.xml")).text()).toContain(detail);
  for (const url of ["/","/explore",showPath+"?sort=oldest","/search?tab=episodes"]) {
    await page.goto(url);
    await expect(main.locator(".episode-row").first()).toContainText(title);
  }
  const suggest="/api/search/suggestions?q="+encodeURIComponent(title);
  expect((await (await guest.get(suggest)).json()).items[0].href).toBe(detail);
  await db.query("UPDATE podcasts SET is_featured=true,featured_at=now(),featured_order=1 WHERE id=$1",[podcast]);
  for(const url of ["/","/explore","/categories/mon-culture"]) {
    await page.goto(url);
    await expect(main.getByRole("region",{name:"Featured podcasts"})).toContainText("ဘာသာမန်");
    await expect(main.getByText("Trending podcasts")).toHaveCount(0);
    await responsive();
  }
  await page.goto("/search?q="+encodeURIComponent("မန်"));
  await expect(main.locator(".episode-row").first()).toContainText(title);
  await responsive();
  await page.goto("/studio/episodes?sort=published&status=published&podcast="+podcast+"&q="+encodeURIComponent(title));
  await expect(main.locator("article")).toHaveCount(1);
  await responsive();
  await page.goto("/studio");
  await expect(page.locator(".episode-counts strong")).toHaveText(["1","1","0","0","0"]);
  await exercisePlayer(page,guest,podcast,showPath,draft.id,title);
  await exerciseCommunity(page,guest,db,podcast,showPath,draft.id,title);
  await exerciseAnalytics(page,guest,db,podcast,draft.id,title,foreign);
  expect((await action("unpublish")).status()).toBe(200);
  expect((await guest.get(playback)).status()).toBe(404);
  expect((await action("archive")).status()).toBe(200);
  expect((await guest.get(detail)).status()).toBe(404);
  expect((await action("restore")).status()).toBe(200);
  expect((await row()).status).toBe("draft");
  expect((await action("publish")).status()).toBe(200);
  return async () => {
    expect(await (await guest.get("/sitemap.xml")).text()).not.toContain(detail);
    expect((await (await guest.get(suggest)).json()).items).toEqual([]);
    for(const url of ["/","/explore","/categories/mon-culture","/search?q="+encodeURIComponent(title)]) {
      const content=await (await guest.get(url)).text();
      expect(content).not.toContain(draft.id);
      expect(content).not.toContain(podcast);
    }
    for (const url of [detail,playback,art]) expect((await guest.get(url)).status()).toBe(404);
  };
}
