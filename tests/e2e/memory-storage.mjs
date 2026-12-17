// Preloaded only in Playwright. Use real SDK commands and signed URLs against a private loopback store.
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
const sdk = createRequire(import.meta.url)("@aws-sdk/client-s3");
const endpoint = "http://127.0.0.1:3181";
const bucket = "in-memory-test-only";
if (process.env.R2_BUCKET_NAME !== bucket) throw new Error("Expected an isolated test bucket.");
sdk.S3Client = class extends sdk.S3Client {
  constructor(options) { super({ ...options, endpoint }); }
};
const objects = new Map();
if(process.env.LAB_AUDIO && process.env.LAB_COVER){
  const {readFile}=await import("node:fs/promises");
  const {silentMP3}=await import("../mp3.ts");
  objects.set("/"+bucket+"/"+process.env.LAB_AUDIO,{bytes:silentMP3(),etag:'"lab-audio"',type:"audio/mpeg"});
  objects.set("/"+bucket+"/"+process.env.LAB_COVER,{bytes:await readFile("tests/fixtures/2.webp"),etag:'"lab-cover"',type:"image/webp"});
} else {
  // The SQL suite creates synthetic records before this in-memory bucket starts.
  // Seed only the existing cover references. New uploads still require real PUTs.
  const {runtimeDatabase}=await import("../database.ts");
  const {default:pg}=await import("pg");
  const {readFile}=await import("node:fs/promises");
  const db=new pg.Client({connectionString:runtimeDatabase()});
  try {
    await db.connect();
    const {rows}=await db.query(`SELECT cover_image_key AS key FROM podcasts WHERE cover_image_key IS NOT NULL
      UNION SELECT artwork_object_key FROM episodes WHERE artwork_object_key IS NOT NULL`);
    const bytes=await readFile("tests/fixtures/2.webp");
    for(const {key} of rows) objects.set("/"+bucket+"/"+key,{bytes,etag:'"seed-cover"',type:"image/webp"});
  } finally {await db.end();}
}
const server = createServer(async (req,res) => {
  const url = new URL(req.url, endpoint);
  const key = url.pathname;
  const send = code => res.writeHead(code).end();
  res.setHeader("Access-Control-Allow-Origin","http://127.0.0.1:3179");
  res.setHeader("Access-Control-Allow-Headers","content-type,range,if-none-match");
  res.setHeader("Access-Control-Allow-Methods","PUT, GET, HEAD");
  if (req.method === "OPTIONS") return send(204);
  if (!key.startsWith("/" + bucket + "/")) return send(403);
  if (!req.headers.authorization) {
    if (!url.searchParams.has("X-Amz-Signature")) return send(403);
    if (req.method === "PUT" && (!key.includes("/incoming/") ||
        req.headers["if-none-match"] !== "*" || !url.searchParams.get("X-Amz-SignedHeaders").includes("content-length;content-type;host;if-none-match"))) return send(403);
    if (req.method === "GET" && !key.includes("/audio/")) return send(403);
  }
  if (req.method === "DELETE") { objects.delete(key); return send(204); }
  if (req.method === "PUT") {
    if (req.headers["if-none-match"] === "*" && objects.has(key)) return send(412);
    const source = req.headers["x-amz-copy-source"];
    if (source) {
      const obj = objects.get("/" + source.replace(/^\//,""));
      if (!req.headers.authorization || !obj || obj.etag !== req.headers["x-amz-copy-source-if-match"]) return send(412);
      objects.set(key,{ ...obj,type:req.headers["content-type"] });
      res.setHeader("Content-Type","application/xml");
      return res.end(`<CopyObjectResult><ETag>${obj.etag}</ETag></CopyObjectResult>`);
    }
    const chunks = [];
    try { for await (const chunk of req) chunks.push(chunk); } catch { return send(400); }
    const bytes = Buffer.concat(chunks);
    const etag = '"' + createHash("sha256").update(bytes).digest("hex") + '"';
    objects.set(key,{bytes,etag,type:req.headers["content-type"]});
    res.setHeader("ETag",etag);
    return send(200);
  }
  const obj = objects.get(key);
  if (!obj) return send(404);
  if (req.headers["if-match"] && obj.etag !== req.headers["if-match"]) return send(412);
  const { bytes,etag,type } = obj;
  res.setHeader("Content-Type",type);
  res.setHeader("Cache-Control","private, no-store");
  res.setHeader("ETag",etag);
  res.setHeader("Accept-Ranges","bytes");
  if (req.headers.range) {
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
    if (!range || Number(range[1]) >= bytes.length) return send(416);
    const start = Number(range[1]);
    const end = Math.min(Number(range[2] || bytes.length - 1),bytes.length - 1);
    res.setHeader("Content-Range",`bytes ${start}-${end}/${bytes.length}`);
    res.setHeader("Content-Length",end-start+1);
    return res.writeHead(206).end(bytes.subarray(start,end+1));
  }
  res.setHeader("Content-Length",bytes.length);
  res.writeHead(200).end(req.method === "HEAD" ? undefined : bytes);
});
server.listen(3181,"127.0.0.1");
server.unref();
