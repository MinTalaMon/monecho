import {expect,test} from "@playwright/test";

test("privacy drafts, isolated scripts and public indexing rules",async({request,page})=>{
  const home=await request.get("/");
  const csp=home.headers()["content-security-policy"];
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("script-src 'self' 'nonce-");
  expect(csp).not.toContain("unsafe-eval");
  expect(home.headers()["referrer-policy"]).toBe("no-referrer");
  expect(home.headers()["x-content-type-options"]).toBe("nosniff");
  expect(home.headers()["cache-control"]).toContain("no-store");
  expect((await request.get("/")).headers()["content-security-policy"]).not.toBe(csp);
  expect((await request.get("/login")).headers()["x-robots-tag"]).toContain("noindex");
  expect((await request.post("/api/auth/sign-in/email",{headers:{origin:"https://example.test"},data:{}})).status()).toBe(403);
  expect((await request.post("/api/auth/sign-in/email",{data:{name:"a".repeat(17000)}})).status()).toBe(413);
  expect((await request.get("/api/auth/get-session")).status()).toBe(404);
  expect((await request.get("/robots.txt")).status()).toBe(200);
  for(const path of ["privacy","terms","community-guidelines","copyright","contact"]){
    await page.goto("/"+path);
    await expect(page.locator("main h1")).toBeVisible();
    await expect(page.locator(".draft")).toContainText("Draft");
  }
  if(process.env.TEST_DATABASE_URL){
    const xml=await (await request.get("/sitemap.xml")).text();
    expect(xml).toContain("/categories/mon-language");
    expect(xml).not.toMatch(/\/(admin|studio|library|profile|login|settings|notifications)\b/);
  }
});

test("forms keep account fields out of URLs before hydration",async({browser,baseURL})=>{
  const page=await browser.newPage({javaScriptEnabled:false,baseURL});
  try{
    for(const path of ["/login","/register","/reset-password?token=synthetic"]){
      await page.goto(path);
      await expect(page.locator("main form")).toHaveAttribute("method","post");
      await expect(page.locator("main form button:not([type=button])")).toBeDisabled();
    }
  }finally{await page.close();}
});
