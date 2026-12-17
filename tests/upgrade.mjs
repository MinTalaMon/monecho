import {readFile,readdir} from "node:fs/promises";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import assert from "node:assert/strict";
import pg from "pg";
import {testDatabase} from "./database.ts";

const url=testDatabase().replace(/monecho_test$/,"monecho_upgrade");
const db=new pg.Client({connectionString:url});
await db.connect();
try{
  const files=(await readdir("database/migrations")).filter(x=>/^000[1-9]_.*\.sql$/.test(x)).sort();
  assert.equal(files.length,9);
  for(const name of files){
    const sql=(await readFile("database/migrations/"+name,"utf8")).replaceAll("\r\n","\n");
    await db.query(sql);
    await db.query("INSERT INTO schema_migrations(filename,checksum) VALUES ($1,$2)",[name,createHash("sha256").update(sql).digest("hex")]);
  }
  await db.query(`INSERT INTO "user"(id,name,email,"emailVerified") VALUES('lab','Old data','upgrade@example.test',true);
    INSERT INTO "session"(id,"userId",token,"expiresAt","updatedAt") VALUES('old','lab',gen_random_uuid()::text,now()+interval '1 hour',now());
    INSERT INTO creators(user_id,display_name,slug) VALUES ('lab','မန်','upgrade');
    INSERT INTO podcasts(title,creator_id,slug) SELECT 'ဘာသာမန်',id,'existing' FROM creators`);
  execFileSync(process.execPath,["scripts/migrate.ts"],{env:{...process.env,DATABASE_URL:url},stdio:"inherit"});
  assert.equal((await db.query(`SELECT 1 FROM podcasts p JOIN creators c ON p.creator_id=c.id JOIN sign_in_days d ON c.user_id=d.user_id
    WHERE p.title='ဘာသာမန်' AND p.status='draft' AND p.moderation='allowed' AND c.publishing='active'`)).rowCount,1);
  console.log("UPGRADE preserved original draft, owner, account and session day");
}finally{await db.end();}
