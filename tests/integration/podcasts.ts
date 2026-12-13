import { randomUUID } from "node:crypto";
import type pg from "pg";
import { expect } from "vitest";
import { categories, ownedShows, publishedShows } from "../../lib/catalog";
import { changeStatus, saveCreator, saveShow } from "../../lib/manage";
import { claimUpload } from "../../lib/artwork";
import { checkEpisodeTransactions } from "./episodes";

export async function checkPodcastTransactions(client: pg.Client) {
  expect(await categories()).toHaveLength(12);
  const owner = randomUUID();
  const other = randomUUID();
  for (const id of [owner, other]) {
    await client.query('INSERT INTO "user" (id,name,email,"emailVerified") VALUES ($1,$2,$3,true)',
      [id, "Test", id + "@example.test"]);
  }
  const creator = { slug: "unique-owner", displayName: "Owner", biography: "", avatarUrl: "" };
  await saveCreator(owner, creator, true);
  await expect(saveCreator(owner, { ...creator, slug: "duplicate" }, true)).rejects.toMatchObject({ code: "23505" });
  await expect(saveCreator(other, creator, true)).rejects.toMatchObject({ code: "23505" });
  expect((await client.query('SELECT role FROM "user" WHERE id=$1', [other])).rows[0].role).toBe("user");
  await saveCreator(other, { ...creator, slug: "second-owner" }, true);
  const draft = { title: "ဒုၚ်တၠုၚ်", description: "", categories: [], language: "mnw" as const };
  const show = await saveShow(owner, undefined, draft);
  await expect(changeStatus(other, show, "archive")).rejects.toMatchObject({ status: 404 });
  expect(await ownedShows({ userId: other, id: show })).toHaveLength(0);
  const inactive = await client.query("INSERT INTO categories(name,slug,is_active) VALUES ('Hidden','hidden',false) RETURNING id");
  await expect(saveShow(owner, show, { ...draft, title: "Changed", categories: [inactive.rows[0].id] })).rejects.toMatchObject({ status: 400 });
  expect((await ownedShows({ userId: owner, id: show }))[0]).toMatchObject({ title: draft.title, status: "draft" });
  for (let index = 0; index < 10; index++) await saveShow(owner, undefined, draft);
  const first = await ownedShows({ userId: owner });
  expect(new Set(first.map(item => item.slug)).size).toBe(11);
  expect(await ownedShows({ userId: owner }, { page: 2 })).toEqual(first.slice(10));
  expect(await publishedShows()).toHaveLength(0);
  await client.query("UPDATE creators SET upload_window=date_trunc('minute',now()), upload_count=10 WHERE user_id=$1", [owner]);
  await expect(claimUpload(owner)).rejects.toMatchObject({ status: 429 });
  await claimUpload(other);
  await checkEpisodeTransactions(client, owner, other, show);
}
