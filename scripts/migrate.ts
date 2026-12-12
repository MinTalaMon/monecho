import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import nextEnv from "@next/env";
import pg from "pg";
import { databaseUrl } from "../lib/database-url.ts";

const directory = new URL("../database/migrations/", import.meta.url);

async function migrate() {
  nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
  const connectionString = databaseUrl();
  const names = (await readdir(directory)).filter((name) => name.endsWith(".sql")).sort();
  if (names[0] !== "0001_schema_migrations.sql" ||
      names.some((name) => !/^\d{4}_[a-z0-9_]+\.sql$/.test(name)) ||
      new Set(names.map((name) => name.slice(0, 4))).size !== names.length) {
    throw new Error("Invalid migration sequence. Check the numbered SQL filenames.");
  }

  const migrations = await Promise.all(names.map(async (name) => {
    const sql = (await readFile(new URL(name, directory), "utf8")).replace(/\r\n/g, "\n");
    return { name, sql, checksum: createHash("sha256").update(sql).digest("hex") };
  }));

  const client = new pg.Client({ connectionString, connectionTimeoutMillis: 3_000 });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL lock_timeout = '10s'");
    await client.query("SELECT pg_advisory_xact_lock(hashtext('monecho:migrations'))");
    const ledger = await client.query("SELECT to_regclass('public.schema_migrations') AS name");
    const applied = ledger.rows[0].name
      ? (await client.query<{ filename: string; checksum: string }>(
          "SELECT filename, checksum FROM public.schema_migrations ORDER BY filename",
        )).rows
      : [];

    if (applied.some((row, index) =>
      row.filename !== migrations[index]?.name || row.checksum !== migrations[index]?.checksum)) {
      throw new Error("Migration history differs from the SQL files. Restore the applied files before continuing.");
    }

    const pending = migrations.slice(applied.length);
    for (const migration of pending) {
      await client.query(migration.sql);
      await client.query("INSERT INTO public.schema_migrations (filename, checksum) VALUES ($1, $2)",
        [migration.name, migration.checksum]);
    }
    await client.query("COMMIT");
    console.log(pending.length ? `Applied: ${pending.map((item) => item.name).join(", ")}` : "Database is up to date.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

migrate().catch((error: unknown) => {
  // Only print our own actionable messages or a driver error code. Driver messages may contain connection details.
  const safeMessages = ["Set DATABASE_URL", "Invalid migration sequence", "Migration history differs"];
  const code = error instanceof Error && "code" in error ? String(error.code) : "";
  const detail = error instanceof Error && safeMessages.some((prefix) => error.message.startsWith(prefix))
    ? error.message
    : `Check database access and pending SQL${/^[A-Z0-9_]+$/.test(code) ? ` (${code})` : ""}.`;
  console.error("Migration failed.", detail);
  process.exitCode = 1;
});
