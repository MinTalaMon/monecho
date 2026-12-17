import nextEnv from "@next/env";
import {z} from "zod";
import {getPool} from "../lib/db.ts";
import {bootstrap} from "../lib/admin/bootstrap.ts";

nextEnv.loadEnvConfig(process.cwd(),true);
const email=z.email().safeParse(process.argv[2]?.trim().toLowerCase());
if(!email.success || process.argv[3]!=="--confirm") {
  console.error("Use npm run admin:bootstrap -- verified-email --confirm");
  process.exitCode=1;
} else {
  try {
    if(!await bootstrap(email.data)) throw new Error();
    console.log("First administrator established. Sign in again.");
  } catch {
    console.error("Setup refused. Check database access, verification, suspension and existing administrators.");
    process.exitCode=1;
  } finally { await getPool().end(); }
}
