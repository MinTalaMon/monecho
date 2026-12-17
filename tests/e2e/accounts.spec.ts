import {testDatabase} from "../database";
import {deniedAdmin,exerciseAdmin} from "./admin-journey";
import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import pg from "pg";
import { exerciseStudio } from "./studio-journey";

test("guests are redirected from every private page", async ({ page }) => {
  test.setTimeout(90_000);
  await deniedAdmin(page.request,401);
  for (const path of ["/profile", "/profile/edit", "/settings", "/studio", "/admin", "/library", "/library/history", "/library/following", "/library/saved", "/library/liked", "/library/playlists", "/notifications", "/studio/comments", "/studio/analytics", "/become-creator", "/studio/podcasts", "/studio/profile"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
});

test("verified listener account from registration through recovery and logout", async ({ page, request }) => {
  test.skip(!process.env.TEST_DATABASE_URL, "Requires a dedicated migrated test database.");
  test.setTimeout(260_000);
  const blocked:string[]=[];
  await page.exposeFunction("recordBlockedDirective",(name:string)=>blocked.push(name));
  await page.addInitScript(()=>document.addEventListener("securitypolicyviolation",event=>{
    const report=Reflect.get(window,"recordBlockedDirective");
    if(typeof report==="function") report(event.effectiveDirective);
  }));
  const db = new pg.Client({ connectionString: testDatabase() });
  const email = `listener-${randomUUID()}@example.test`;
  const password = randomUUID();
  const replacement = randomUUID();
  const mailbox: string[] = [];
  const mail = createServer(async (req, res) => {
    if (req.url !== "/emails" || req.method !== "POST" || req.headers.authorization !== "Bearer test-local-mail-only") {
      res.writeHead(404).end(); return;
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString());
    if ([body.to].flat().includes(email)) mailbox.push(body.text);
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ id: randomUUID() }));
  });
  function mailLink(path: string) {
    const links = mailbox.flatMap((body) => body.split("\n").filter(line => line.startsWith("http://127.0.0.1:3179/api/auth/" + path)));
    if (!links.length) throw new Error("Expected account email was not captured.");
    return links[links.length - 1];
  }
  await db.connect();
  await new Promise<void>((resolve, reject) => { mail.once("error", reject); mail.listen(3180, "127.0.0.1", resolve); });
  try {
    await page.goto("/register");
    await page.getByLabel("Display name").fill("Mon Listener");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Show password" }).click();
    expect(await page.getByLabel("Password", { exact: true }).getAttribute("type")).toBe("text");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("status")).toContainText("Check your inbox");
    const signup = { email, name: "Listener", password };
    const roleInput = await request.post("/api/auth/sign-up/email", {
      data: { ...signup, email: `other-${email}`, role: "admin" },
    });
    expect(roleInput.status()).toBe(400);
    const duplicate = await request.post("/api/auth/sign-up/email", { data: signup });
    expect(await duplicate.json()).toEqual({ ok: true });
    const profile = await db.query('SELECT u.role, p.user_id FROM "user" u JOIN profiles p ON p.user_id = u.id WHERE u.email = $1', [email]);
    expect(profile.rowCount).toBe(1);
    expect(profile.rows[0].role).toBe("user");
    const postLogin = (pass: string) => request.post("/api/auth/sign-in/email", { data: { email, password: pass } });
    expect((await postLogin(password)).ok()).toBe(false);
    expect((await postLogin(randomUUID())).ok()).toBe(false);

    await page.goto(mailLink("verify-email"));
    await expect(page.getByRole("status")).toContainText("Email verified");
    await page.goto("/login");
    async function login(pass: string) {
      await page.getByLabel("Email address").fill(email);
      await page.getByLabel("Password", { exact: true }).fill(pass);
      await page.getByRole("button", { name: "Log in" }).click();
      await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible();
    }
    await db.query('UPDATE "user" SET suspended=true WHERE email=$1',[email]);
    expect((await postLogin(password)).ok()).toBe(false);
    await db.query('UPDATE "user" SET suspended=false WHERE email=$1',[email]);
    await login(password);
    await db.query('UPDATE "session" SET "expiresAt"=now()-interval \'1 minute\' WHERE "userId"=$1',[profile.rows[0].user_id]);
    expect((await page.request.get("/api/listening-history")).status()).toBe(401);
    await page.goto("/login");
    await login(password);
    await db.query('UPDATE "user" SET suspended=true WHERE email=$1',[email]);
    expect((await page.request.get("/api/community?view=inbox")).status()).toBe(401);
    expect((await page.request.post("/api/podcasts",{headers:{origin:new URL(page.url()).origin}})).status()).toBe(401);
    await db.query('UPDATE "user" SET suspended=false WHERE email=$1',[email]);
    await page.getByLabel("Account menu").click();
    await expect(page.getByRole("banner").getByRole("link", { name: "Settings" })).toBeVisible();
    await expect(page.getByRole("banner").getByRole("link", { name: "Administration" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.goto("/library/saved");
    await expect(page.getByText("Saved episodes will appear", { exact: false })).toBeVisible();
    await page.goto("/profile");
    await page.reload();
    await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible();
    const cookie = (await page.context().cookies()).find(item => item.name.endsWith(".session_token"));
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("Lax");
    await page.getByRole("link", { name: "Edit profile" }).click();
    const otherId = randomUUID();
    const taken = "member_" + randomUUID().slice(0, 8);
    await db.query('INSERT INTO "user" (id, name, email, "emailVerified") VALUES ($1, $2, $3, true)',
      [otherId, "Another listener", `member-${email}`]);
    await db.query("UPDATE profiles SET username = $1 WHERE user_id = $2", [taken, otherId]);
    await page.getByLabel("Display name").fill("Mon Echo Listener");
    await page.getByLabel("Username", { exact: true }).fill(taken);
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("That username is already taken.");
    const beforeSave = await db.query('SELECT name FROM "user" WHERE email = $1', [email]);
    expect(beforeSave.rows[0].name).toBe("Mon Listener");
    await page.getByLabel("Username", { exact: true }).fill("mon_" + randomUUID().slice(0, 8));
    await page.getByLabel("Biography").fill("Mon stories");
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByRole("status")).toHaveText("Profile saved.");
    await page.getByRole("link", { name: "Back to profile" }).click();
    await expect(page.getByRole("heading", { name: "Mon Echo Listener" })).toBeVisible();
    const otherProfile = await db.query("SELECT display_name, username FROM profiles WHERE user_id = $1", [otherId]);
    expect(otherProfile.rows[0]).toEqual({ display_name: "Another listener", username: taken });
    for (const path of ["/admin", "/studio"]) {
      await page.goto(path);
      await expect(page.getByRole("main").getByRole("alert")).toContainText("does not have access");
    }
    expect((await page.request.get("/api/studio/analytics/export")).status()).toBe(403);
    await deniedAdmin(page.request,403);
    await exerciseStudio(page, request, db, profile.rows[0].user_id, otherId);
    await page.goto("/studio");
    await expect(page.getByRole("heading", { name: "Creator Studio" })).toBeVisible();
    await page.goto("/admin");
    await expect(page.getByRole("main").getByRole("alert")).toContainText("does not have access");
    await deniedAdmin(page.request,403);
    await db.query('UPDATE "user" SET role = $1 WHERE email = $2', ["admin", email]);
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Administration" })).toBeVisible();

    await exerciseAdmin(page,db,profile.rows[0].user_id,otherId);
    await page.goto("/forgot-password");
    await page.getByLabel("Email address").fill(email);
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByRole("status")).toContainText("check your inbox");
    const expiredLink = mailLink("reset-password/");
    await db.query(`UPDATE verification SET "expiresAt"=now()-interval '1 minute' WHERE value=$1`,[profile.rows[0].user_id]);
    await page.goto(expiredLink);
    await expect(page.getByRole("main").getByRole("alert")).toContainText("valid reset link");
    await page.goto("/forgot-password");
    await page.getByLabel("Email address").fill(email);
    await page.getByRole("button",{name:"Send reset link"}).click();
    await expect(page.getByRole("status")).toContainText("check your inbox");
    const resetLink = mailLink("reset-password/");
    expect(resetLink).not.toBe(expiredLink);
    await page.goto(resetLink);
    await page.getByLabel("New password").fill(replacement);
    await page.getByRole("button", { name: "Save new password" }).click();
    await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/login$/);
    expect((await postLogin(password)).ok()).toBe(false);
    await login(replacement);
    await page.goto(resetLink);
    await expect(page.getByRole("main").getByRole("alert")).toContainText("valid reset link");
    await page.goto("/settings");
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page.getByRole("heading", { name: "The Voice of Mon People" })).toBeVisible();
    await page.goto("/profile");
    await expect(page).toHaveURL(/\/login$/);
    expect((await db.query('SELECT id FROM "session" WHERE "userId" = $1', [profile.rows[0].user_id])).rowCount).toBe(0);
    expect(blocked).toEqual([]);
    for (let i = 0; i < 3; i++) await request.post("/api/auth/send-verification-email", { data: { email } });
    expect((await request.post("/api/auth/send-verification-email", { data: { email } })).status()).toBe(429);
  } finally {
    await db.end();
    await new Promise<void>((resolve) => mail.close(() => resolve()));
  }
});
