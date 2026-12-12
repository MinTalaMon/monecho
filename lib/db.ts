import pg from "pg";
import { databaseUrl } from "./database-url.ts";

// Keep the pool across development reloads. Build-time page generation needs no database.
const runtime = globalThis as typeof globalThis & { monEchoPool?: pg.Pool };

export function getPool(): pg.Pool {
  if (!runtime.monEchoPool) {
    const pool = new pg.Pool({
      connectionString: databaseUrl(),
      application_name: "monecho",
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 3_000,
      statement_timeout: 5_000,
      query_timeout: 6_000,
    });
    pool.on("error", () => console.error("MonEcho lost an idle database connection."));
    runtime.monEchoPool = pool;
  }
  return runtime.monEchoPool;
}
