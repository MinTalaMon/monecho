import nextEnv from "@next/env";
import { getPool } from "../lib/db.ts";
import { cleanAudio } from "../lib/media-cleanup.ts";
import { artworkConfigured } from "../lib/storage.ts";
import { cleanCovers } from "../lib/artwork.ts";

nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
if (!artworkConfigured()) {
  console.error("Configure private R2 storage before running cleanup.");
  process.exitCode = 1;
} else {
  try {
    await cleanAudio();
    await cleanCovers();
    console.log("Checked one batch of pending media cleanup.");
  } catch {
    console.error("Media cleanup incomplete. Check database and storage access, then retry.");
    process.exitCode = 1;
  } finally { await getPool().end(); }
}
