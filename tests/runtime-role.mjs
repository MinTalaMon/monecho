import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
import pg from "pg";
import {runtimeDatabase,testDatabase} from "./database.ts";

const owner=new pg.Client({connectionString:testDatabase()});
const runtime=new pg.Client({connectionString:runtimeDatabase()});
try {
  await owner.connect();
  const {rows}=await owner.query("SELECT format('CREATE ROLE monecho_runtime LOGIN NOINHERIT PASSWORD %L', $1::text) AS ddl", [process.env.MONECHO_RUNTIME_PASSWORD]);
  await owner.query(rows[0].ddl);
  await owner.query(await readFile(new URL("../database/runtime-grants.sql",import.meta.url),"utf8"));
  await runtime.connect();
  const result=await runtime.query(`SELECT current_user,
    has_schema_privilege('public','CREATE') AS ddl,
    has_table_privilege('audit_logs','UPDATE,DELETE,TRUNCATE') AS audit,
    has_table_privilege('schema_migrations','INSERT,UPDATE,DELETE,TRUNCATE') AS migrate`);
  assert.deepEqual(result.rows[0],{current_user:"monecho_runtime",ddl:false,audit:false,migrate:false});
  await runtime.query("SELECT filename,applied_at FROM schema_migrations WHERE filename='0009_creator_analytics.sql'");
  assert.equal((await runtime.query("SELECT has_column_privilege('moderation_notices','message','UPDATE') AS editable")).rows[0].editable,false);
  console.log("Runtime role verified, no schema creation, ledger writes or audit rewrites.");
} catch {
  console.error("Disposable role setup or privilege assertion failed.");
  process.exitCode=1;
} finally {
  await Promise.all([owner.end(),runtime.end()]);
}
