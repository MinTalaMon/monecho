import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { expect, it } from "vitest";
import pg from "pg";
import { GET } from "../../app/api/health/db/route";
import { getPool } from "../../lib/db";
import { checkPodcastTransactions } from "./podcasts";

const execute = promisify(execFile);

it("serializes migrations and verifies health, ownership, pagination and creator transactions", async () => {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("Set TEST_DATABASE_URL to an empty, dedicated test database.");
  const client = new pg.Client({ connectionString: url });
  const oldUrl = process.env.DATABASE_URL;
  await client.connect();
  try {
    const existing = await client.query("SELECT to_regclass('public.schema_migrations') AS ledger");
    expect(existing.rows[0].ledger, "This test requires a fresh migration ledger.").toBeNull();

    const run = () => execute(process.execPath, ["scripts/migrate.ts"], {
      env: { ...process.env, DATABASE_URL: url },
    });
    const runs = await Promise.all([run(), run()]);
    expect(runs.filter(({ stdout }) => stdout.includes("Applied:"))).toHaveLength(1);
    expect((await run()).stdout).toContain("Database is up to date.");
    const rows = await client.query("SELECT filename FROM public.schema_migrations ORDER BY filename");
    expect(rows.rows).toContainEqual({ filename: "0001_schema_migrations.sql" });

    process.env.DATABASE_URL = url;
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ database: "available" });
    await checkPodcastTransactions(client);
  } finally {
    if (process.env.DATABASE_URL === url) await getPool().end();
    if (oldUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = oldUrl;
    await client.end();
  }
}, 30_000);
