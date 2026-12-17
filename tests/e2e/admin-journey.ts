import {test,expect,type Page,type APIRequestContext} from "@playwright/test";
import type pg from "pg";

const headers={origin:"http://127.0.0.1:3179"};
export async function deniedAdmin(api:APIRequestContext,status:number){
  expect((await api.get("/api/admin/analytics/export")).status()).toBe(status);
  expect((await api.get("/api/admin/media/audio/invalid")).status()).toBe(status);
  expect((await api.post("/api/admin",{headers,data:{action:"role",role:"admin",confirmed:true}})).status()).toBe(status);
}
export async function exerciseAdmin(page:Page,db:pg.Client,id:string,other:string){
  const api=page.request;
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("response",res=>{
    if(new URL(res.url()).pathname.startsWith("/api/admin/media/") && res.status()>=500)
      errors.push("Unexpected moderation media error "+res.status());
  });
  const main=page.getByRole("main");
  const layout=async()=>expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const visit=async(path:string)=>{
    const response=await page.goto("/admin"+path);
    expect(response?.status()).toBe(200);
    await expect(main.locator("h1")).toBeVisible();
    await expect(page.locator(".player")).toHaveCount(0);
    await layout();
  };
  expect((await api.post("/api/admin",{headers:{origin:"https://example.test"},data:{}})).status()).toBe(403);
  expect((await api.post("/api/admin",{headers,data:{actor:id,action:"role",role:"admin"}})).status()).toBe(400);
  const report=(await db.query("SELECT id,episode_id FROM reports WHERE reporter_id=$1 AND target_type='episode'",[id])).rows[0];
  const show=(await db.query("SELECT podcast_id FROM episodes WHERE id=$1",[report.episode_id])).rows[0].podcast_id;
  const creator=(await db.query("SELECT id FROM creators WHERE user_id=$1",[id])).rows[0].id;
  const preview="/api/admin/media/audio/"+report.episode_id;
  const media=await api.get(preview,{maxRedirects:0});
  expect(media.status()).toBe(307);
  expect(media.headers()["cache-control"]).toContain("no-store");
  expect((await api.get("/api/episodes/"+report.episode_id+"/playback",{maxRedirects:0})).status()).toBe(404);
  const download=await api.get("/api/admin/analytics/export?range=7");
  expect(download.status()).toBe(200);
  expect(await download.text()).not.toContain(id);
  expect((await api.get("/api/admin/analytics/export?range=custom&to=invalid")).status()).toBe(400);
  for(const width of [1440,1024,768,375]){
    await page.setViewportSize({width,height:860});
    await visit("");
    if(width===375 || width===1440) await page.screenshot({path:test.info().outputPath("admin-"+width+".png")});
    await visit("/reports/"+report.id);
    await visit("/users");
    await visit("/analytics");
  }
  await page.getByRole("button",{name:"Administration menu"}).click();
  await page.getByRole("navigation",{name:"Administration"}).getByText("Categories").click();
  await main.getByRole("link",{name:"New category"}).click();
  await main.getByRole("button",{name:"Create category"}).click();
  const confirm=async()=>{
    const dialog=page.getByRole("dialog");
    await dialog.getByLabel("Reason for audit log").fill("Review completed");
    const result=page.waitForResponse(r=>r.url().endsWith("/api/admin")&&r.request().method()==="POST");
    await dialog.getByRole("button",{name:"Confirm"}).click();
    expect((await result).status()).toBe(200);
    await expect(dialog).toHaveCount(0);
  };
  await page.getByRole("dialog").getByLabel("Name",{exact:true}).fill("ဘာသာမန်");
  await page.getByLabel("Slug",{exact:true}).fill("admin-mon");
  await page.getByLabel("Display order").fill("0");
  await confirm();
  await main.getByRole("link",{name:"ဘာသာမန်"}).click();
  await main.getByRole("button",{name:"Archive category"}).click();
  await confirm();
  await expect(main.getByRole("button",{name:"Activate category"})).toBeVisible();
  await visit("/reports/"+report.id);
  await main.getByRole("button",{name:"Assign review"}).click();
  await confirm();
  await main.getByRole("button",{name:"Dismiss report"}).click();
  await confirm();
  await expect(main).toContainText("dismissed");
  for(const path of ["/users/"+other,"/creators","/creators/"+creator,"/podcasts","/podcasts/"+show,
    "/episodes","/episodes/"+report.episode_id,"/comments","/reports","/moderation","/featured","/audit-logs","/settings"]){
    await visit(path);
  }
  expect(errors).toEqual([]);
  await page.setViewportSize({width:1280,height:860});
}
