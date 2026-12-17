import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import pg from "pg";
import {testDatabase} from "./database.ts";
import {getPool} from "../lib/db.ts";
import {createAuth} from "../lib/auth.ts";
import {randomBytes} from "node:crypto";

const url=testDatabase();
process.env.DATABASE_URL=url.replace(/monecho_test$/,"monecho_restore");
process.env.BETTER_AUTH_URL="http://127.0.0.1:3179";
process.env.BETTER_AUTH_SECRET=randomBytes(32).toString("hex");
const source=new pg.Client({connectionString:url}),restored=getPool();
await source.connect();
async function snapshot(client){
  const tables=(await client.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY 1")).rows;
  const counts={};
  for(const {tablename} of tables){
    assert.match(tablename,/^[a-zA-Z_]+$/);
    const {rows}=await client.query('SELECT count(*) n FROM public."'+tablename+'"');
    counts[tablename]=Number(rows[0].n);
  }
  const state=(await client.query(`SELECT
    (SELECT count(*) FROM pg_constraint WHERE connamespace='public'::regnamespace AND contype='f' AND convalidated) AS fk,
    (SELECT count(*) FROM pg_indexes WHERE schemaname='public') AS indexes,
    (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal) AS triggers,
    (SELECT count(*) FROM episodes e JOIN podcasts p ON e.podcast_id=p.id JOIN creators c ON p.creator_id=c.id JOIN "user" u ON c.user_id=u.id) AS related`)).rows[0];
  const digest=createHash("sha256");
  for(const sql of ['SELECT * FROM episodes ORDER BY id','SELECT * FROM podcasts ORDER BY id',
    'SELECT * FROM account ORDER BY id','SELECT * FROM "user" ORDER BY id','SELECT * FROM schema_migrations ORDER BY filename'])
    digest.update(JSON.stringify((await client.query(sql)).rows));
  return {counts,state,digest:digest.digest("hex")};
}
try{
  const original=await snapshot(source),copy=await snapshot(restored);
  assert.deepEqual(original,copy);
  assert.equal(Number(copy.state.related),copy.counts.episodes);
  assert.ok(copy.counts.account && copy.counts.episodes && copy.counts.schema_migrations===10);
  const ctx=await createAuth().$context;
  const user=await ctx.internalAdapter.findUserByEmail((await restored.query('SELECT email FROM "user" JOIN account a ON "user".id=a."userId" LIMIT 1')).rows[0].email);
  assert.ok(user?.user);
  console.log("RESTORE",Object.keys(copy.counts).length,"tables",copy.state,"users",copy.counts.user,"accounts",copy.counts.account,"episodes",copy.counts.episodes);
} finally {await source.end();await restored.end();}
