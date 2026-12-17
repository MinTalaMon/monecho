import nextEnv from "@next/env";
import {execFile} from "node:child_process";
import {existsSync} from "node:fs";
import {resolve} from "node:path";
import {promisify} from "node:util";
import pg from "pg";
import {databaseUrl} from "../lib/database-url.ts";
import {siteOrigin} from "../lib/site.ts";
import {emailConfigured} from "../lib/email.ts";
import {artworkConfigured} from "../lib/storage.ts";

const release=process.argv.includes("--release");
nextEnv.loadEnvConfig(process.cwd(),!release);
const env=process.env;
function check(ok:boolean,label:string,required=true) {
  console.log(ok?"PASS":required?"FAIL":"WARN",label);
  if(!ok && required) process.exitCode=1;
}
function integer(name:string,low:number,high:number) {
  const n=Number(env[name]);
  check(!env[name] || (Number.isInteger(n) && n>=low && n<=high),name);
}

let origin:URL|undefined;
try {origin=new URL(siteOrigin());} catch { /* Only log the setting name. */ }
check(!!origin,"BETTER_AUTH_URL");
if(release) check(origin?.protocol==="https:" && !["localhost","127.0.0.1","[::1]"].includes(origin.hostname),"HTTPS release origin");
check((env.BETTER_AUTH_SECRET?.trim().length??0)>=32 && new Set(env.BETTER_AUTH_SECRET).size>=12,"BETTER_AUTH_SECRET length and variety");
check(!Object.keys(env).some(key=>/^(MONECHO_TEST|MONECHO_RUNTIME_PASSWORD|LAB_|TEST_DATABASE_URL|RESEND_BASE_URL)/.test(key) && env[key]),"No test overrides");
check(emailConfigured() && env.RESEND_API_KEY!=="test-local-mail-only","Resend key and sender format",release);
check(artworkConfigured() && !/^(in-memory-test-only|monecho-test-)/.test(env.R2_BUCKET_NAME??""),"Private R2 settings",release);
integer("MAX_AUDIO_FILE_SIZE_MB",1,1024);
integer("SEARCH_PAGE_SIZE",1,50);
integer("NEXT_PUBLIC_COMMENT_LIMIT",1,2000);
integer("NEXT_PUBLIC_NOTIFICATION_SECONDS",30,3600);
check(["opt-in","off"].includes(env.NEXT_PUBLIC_GUEST_ANALYTICS||"opt-in"),"Guest analytics choice");

const local=resolve(".tools","ffprobe.exe");
const binary=env.FFPROBE_PATH || (process.platform==="win32" && existsSync(local)?local:"ffprobe");
try {
  const {stdout}=await promisify(execFile)(binary,["-version"],{timeout:5000,maxBuffer:65536,windowsHide:true});
  check(stdout.startsWith("ffprobe version"),"FFprobe");
} catch {check(false,"FFprobe");}

let db:pg.Client|undefined;
try {
  const connectionString=databaseUrl();
  db=new pg.Client({connectionString,connectionTimeoutMillis:3000,statement_timeout:5000});
  await db.connect();
  const {rows:[row]}=await db.query(`SELECT current_database() AS name, current_user AS role,
    pg_encoding_to_char(encoding) AS encoding,
    has_table_privilege('public.episodes','SELECT') AND has_table_privilege('public.session','INSERT') AS connected,
    rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls
      OR has_schema_privilege('public','CREATE') OR has_database_privilege(current_database(),'CREATE')
      OR has_table_privilege('public.audit_logs','UPDATE,DELETE,TRUNCATE')
      OR has_table_privilege('public.schema_migrations','INSERT,UPDATE,DELETE,TRUNCATE')
      OR EXISTS(SELECT 1 FROM pg_auth_members WHERE member=r.oid) AS elevated
    FROM pg_roles r CROSS JOIN pg_database d WHERE r.rolname=current_user AND datname=current_database()`);
  check(row.connected && row.encoding==="UTF8","PostgreSQL connection, UTF8 and required relations");
  check(!row.elevated,"Runtime role without elevated rights",release);
  check(row.role!=="monecho_test" && !/^monecho_(test|restore|upgrade)$/.test(row.name),"Application database");
} catch {check(false,"DATABASE_URL, schema and connectivity");}
finally {await db?.end();}
