import {operationalFailure} from "./log.ts";
import pg from "pg";
import { databaseUrl } from "./database-url.ts";

export async function transaction<T>(work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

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
      idle_in_transaction_session_timeout: 15_000,
      query_timeout: 6_000,
    });
    pool.on("error", error => operationalFailure("database",error));
    runtime.monEchoPool = pool;
  }
  return runtime.monEchoPool;
}
