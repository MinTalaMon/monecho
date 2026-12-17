// Run only inside scripts/test-isolated.ps1. No credentials or browser profiles are saved.
import {chromium,firefox,webkit,expect} from "@playwright/test";
import {spawn} from "node:child_process";
import {randomUUID,randomBytes} from "node:crypto";
import {createServer} from "node:http";
import {once} from "node:events";
import {pathToFileURL} from "node:url";
import {delimiter,resolve} from "node:path";
import {existsSync} from "node:fs";
import {setTimeout as delay} from "node:timers/promises";
import pg from "pg";
import {testDatabase,runtimeDatabase} from "./database.ts";

const origin="http://127.0.0.1:3179";
const db=new pg.Client({connectionString:testDatabase()});
const email="lab@example.test",password=randomUUID();
const cover="covers/"+randomUUID()+".webp",key="audio/"+randomUUID()+".mp3";
const env={...process.env,DATABASE_URL:runtimeDatabase(),BETTER_AUTH_URL:origin,BETTER_AUTH_SECRET:randomBytes(48).toString("hex"),
  MONECHO_TEST_MEDIA_ORIGIN:"http://127.0.0.1:3181",MONECHO_TEST:"loopback",RESEND_API_KEY:"test-local-mail-only",EMAIL_FROM:"accounts@example.test",RESEND_BASE_URL:"http://127.0.0.1:3180",
  R2_ACCOUNT_ID:randomBytes(16).toString("hex"),R2_ACCESS_KEY_ID:randomBytes(16).toString("hex"),R2_SECRET_ACCESS_KEY:randomBytes(32).toString("hex"),
  R2_BUCKET_NAME:"in-memory-test-only",LAB_AUDIO:key,LAB_COVER:cover,NEXT_TELEMETRY_DISABLED:"1"};
const mail=createServer((req,res)=>{req.resume();res.writeHead(200,{"content-type":"application/json"}).end('{"id":"lab"}');});
async function seed(){
  const response=await fetch(origin+"/api/auth/sign-up/email",{method:"POST",headers:{origin,"Content-Type":"application/json"},
    body:JSON.stringify({name:"MonEcho Lab",email,password})});
  expect(response.status).toBe(200);
  const user=(await db.query('UPDATE "user" SET "emailVerified"=true,role=\'admin\' WHERE email=$1 RETURNING id',[email])).rows[0];
  const creator=(await db.query("INSERT INTO creators(user_id,display_name,slug) VALUES ($1,'MonEcho Lab','mon-lab') RETURNING id",[user.id])).rows[0];
  const show=(await db.query(`INSERT INTO podcasts(creator_id,title,slug,description,cover_image_key,cover_bytes,status,published_at,is_featured,featured_order,featured_at)
    VALUES ($1,'ဘာသာမန် · Mon stories','mon-stories','ယေန်သၞာၚ်မန်',$2,2000,'published',now(),true,1,now()) RETURNING id`,[creator.id,cover])).rows[0];
  await db.query("INSERT INTO podcast_categories SELECT $1,id FROM categories WHERE slug='mon-language'",[show.id]);
  const episode=(await db.query(`INSERT INTO episodes(podcast_id,title,slug,description,audio_object_key,audio_file_size,audio_mime_type,
    duration_seconds,bitrate_kbps,sample_rate,channels,status,published_at,audio_status)
    VALUES ($1,'လိက်မန် · Language','language','ယေန်သၞာၚ်မန်',$2,83200,'audio/mpeg',10,64,44100,1,'published',now(),'ready') RETURNING id`,[show.id,key])).rows[0];
  return ["/","/explore","/search?q="+encodeURIComponent("မန်"),"/podcasts/mon-stories","/episodes/"+episode.id,"/studio"];
}
async function login(context){
  const result=await context.request.post(origin+"/api/auth/sign-in/email",{headers:{origin},data:{email,password}});
  expect(result.status()).toBe(200);
}
async function measure(paths){
  const bin=process.env.PATH.split(delimiter).find(dir=>existsSync(resolve(dir,"../lighthouse/core/index.js")));
  if(!bin) throw new Error("Run Lighthouse via npm exec");
  const {default:lighthouse}=await import(pathToFileURL(resolve(bin,"../lighthouse/core/index.js")));
  const context=await chromium.launchPersistentContext("",{channel:"msedge",args:["--remote-debugging-port=3182"]});
  try{
    await login(context);
    const studio=await context.request.get(origin+"/studio");
    expect(studio.url()).toBe(origin+"/studio");
    for(const path of paths){
      const {lhr}=await lighthouse(origin+path,{port:3182,onlyCategories:["performance","accessibility"],logLevel:"error",disableStorageReset:true});
      const a=lhr.audits;
      if(lhr.runtimeError || !lhr.finalDisplayedUrl.startsWith(origin+path.split("?")[0]))throw new Error("Invalid lab page "+path);
      console.log("LIGHTHOUSE",path,JSON.stringify({perf:Math.round(lhr.categories.performance.score*100),accessibility:Math.round(lhr.categories.accessibility.score*100),
        lcp:Math.round(a["largest-contentful-paint"].numericValue),cls:a["cumulative-layout-shift"].numericValue,tbt:a["total-blocking-time"].numericValue,
        bytes:a["total-byte-weight"].numericValue,issues:lhr.categories.accessibility.auditRefs.filter(ref=>a[ref.id].score===0).map(ref=>[ref.id,a[ref.id].details?.items?.[0]?.node?.selector])}));
      if(path==="/")console.log("SETTINGS",lhr.lighthouseVersion,lhr.configSettings.throttling,lhr.configSettings.screenEmulation);
    }
    const tab=await context.newPage();
    await tab.setViewportSize({width:390,height:820});
    await tab.goto(origin+"/");
    await tab.evaluate(()=>{
      window.timings=[];
      new PerformanceObserver(list=>{
        for(const e of list.getEntries()) if(e.interactionId)window.timings.push(e.duration);
      }).observe({type:"event",durationThreshold:16});
    });
    await tab.getByRole("button",{name:"Expand player"}).click();
    await expect(tab.getByRole("dialog")).toBeVisible();
    await tab.keyboard.press("Escape");
    await expect(tab.getByRole("dialog")).toBeHidden();
    await tab.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    console.log("LAB interactions (ms, only reported events >=16ms)",await tab.evaluate(()=>window.timings));
    await tab.close();
    for(const path of ["/api/health/db","/api/search/suggestions?q=Mon"]){
      const samples=[];
      for(let i=0;i<21;i++) await Promise.all(Array.from({length:4},async()=>{
        const start=performance.now(),res=await fetch(origin+path);
        expect(res.status).toBe(200);
        await res.arrayBuffer();
        if(i)samples.push(performance.now()-start);
      }));
      console.log("API",path,"p95 ms",samples.sort((a,b)=>a-b)[75].toFixed(2));
    }
  } finally {await context.close();}
}
async function matrix(paths){
  const issues=[];
  for(const engine of [chromium,firefox,webkit]){
    const browser=await engine.launch();
    try{
      const context=await browser.newContext({reducedMotion:"reduce"});
      const page=await context.newPage();
      await page.addInitScript(()=>document.addEventListener("securitypolicyviolation",e=>{
        console.error("Blocked resource",e.effectiveDirective);
      }));
      page.on("response",res=>{
        if(res.status()>=500) issues.push([engine.name(),"HTTP",res.status(),res.request().resourceType()]);
      });
      page.on("console",entry=>{
        if(entry.type()==="error") issues.push([engine.name(),"console error",new URL(page.url()).pathname,entry.location().lineNumber]);
      });
      page.on("pageerror",error=>issues.push([engine.name(),"error",error.name]));
      await login(context);
      for(const width of [320,375,390,768,1024,1440,1920]){
        await page.setViewportSize({width,height:820});
        for(const path of [...paths,"/library","/profile","/admin","/admin/users","/studio/analytics","/register","/login"]){
          const response=await page.goto(origin+path);
          expect(response.status()).toBe(200);
          await expect(page.locator("main h1").first()).toBeAttached();
          await page.evaluate(()=>document.fonts.ready);
          const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
          if(overflow>1)issues.push([engine.name(),path,width,overflow]);
          if(path==="/" && width===320){
            const player=page.getByRole("region",{name:"Audio player"});
            await player.getByRole("button",{name:"Expand player"}).click();
            await expect(page.getByRole("dialog")).toBeVisible();
            await page.keyboard.press("Escape");
            await expect(page.getByRole("dialog")).toBeHidden();
          }
        }
      }
      await page.goto(origin+paths[4]);
      const play=page.locator("main button").filter({hasText:/Play/}).first();
      await play.click({timeout:8000});
      await expect.poll(()=>page.evaluate(()=>[...document.querySelectorAll("audio")].filter(a=>!a.paused && a.currentTime>0).length),{timeout:8000}).toBe(1);
      console.log("MATRIX",engine.name(),browser.version(),"7 widths, 13 routes, dialog and audio",issues);
    }catch(error){issues.push([engine.name(),error.message.slice(0,400)]);}
    finally{await browser.close();}
  }
  expect(issues).toEqual([]);
}
await db.connect();
const server=spawn(process.execPath,["--import","./tests/e2e/memory-storage.mjs","node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port","3179"],{env,windowsHide:true,stdio:"inherit"});
try{
  mail.listen(3180,"127.0.0.1");await once(mail,"listening");
  for(let i=0;i<100;i++){
    if(server.exitCode!==null)throw new Error("Lab server stopped");
    if((await fetch(origin+"/api/health/db").catch(()=>null))?.ok)break;
    await delay(150);
  }
  const paths=await seed();
  if(process.argv[2]==="measure")await measure(paths);
  else if(process.argv[2]==="matrix")await matrix(paths);
}finally{
  server.kill();mail.close();await db.end();
}
