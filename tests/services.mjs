// Opt-in, read-only connectivity checks. Ignore application credentials and .env files.
import {S3Client,HeadBucketCommand,GetObjectCommand} from "@aws-sdk/client-s3";
import {getSignedUrl} from "@aws-sdk/s3-request-presigner";
import assert from "node:assert/strict";

const env=process.env;
async function probe(name,configured,run) {
  if(!configured){ console.log("SKIP",name,"requires separate TEST credentials");return; }
  try {await run(); console.log("PASS",name);}
  catch {console.error("FAIL",name,"check test credentials, network and provider configuration");process.exitCode=1;}
}

await probe("R2",env.TEST_R2_ACCOUNT_ID || env.TEST_R2_BUCKET_NAME,async()=>{
  const Bucket=env.TEST_R2_BUCKET_NAME;
  const account=env.TEST_R2_ACCOUNT_ID;
  const origin=new URL(env.TEST_R2_ORIGIN).origin;
  assert.equal(origin,env.TEST_R2_ORIGIN);
  assert.match(account,/^[a-f0-9]{32}$/);
  assert.match(Bucket,/^monecho-test-[a-z0-9-]{1,49}[a-z0-9]$/);
  assert.ok(env.TEST_R2_ACCESS_KEY_ID && env.TEST_R2_SECRET_ACCESS_KEY);
  const endpoint="https://"+account+".r2.cloudflarestorage.com";
  const client=new S3Client({region:"auto",endpoint,forcePathStyle:true,credentials:{
    accessKeyId:env.TEST_R2_ACCESS_KEY_ID,secretAccessKey:env.TEST_R2_SECRET_ACCESS_KEY
  }});
  try{
    await client.send(new HeadBucketCommand({Bucket}),{abortSignal:AbortSignal.timeout(10000)});
    const Key="audio/test-fixture.mp3";
    const url=await getSignedUrl(client,new GetObjectCommand({Bucket,Key}),{expiresIn:60});
    const response=await fetch(url,{headers:{origin,Range:"bytes=0-15"},redirect:"error",signal:AbortSignal.timeout(10000)});
    assert.equal(response.status,206);
    assert.equal(response.headers.get("access-control-allow-origin"),origin);
    assert.match(response.headers.get("content-range")??"",/^bytes 0-15\/\d+$/);
    assert.equal((await response.arrayBuffer()).byteLength,16);
    const preflight=await fetch(endpoint+"/"+Bucket+"/incoming/test-fixture.mp3",{
      method:"OPTIONS",headers:{origin,"access-control-request-method":"PUT","access-control-request-headers":"content-type,if-none-match"},
      redirect:"error",signal:AbortSignal.timeout(10000)});
    assert.ok(preflight.ok);
    assert.equal(preflight.headers.get("access-control-allow-origin"),origin);
    assert.match(preflight.headers.get("access-control-allow-methods")??"",/PUT/i);
    const allowed=preflight.headers.get("access-control-allow-headers")?.toLowerCase()??"";
    assert.ok(allowed.includes("if-none-match") && allowed.includes("content-type"));
  } finally {client.destroy();}
});
await probe("Resend read access",env.TEST_RESEND_API_KEY,async()=>{
  const response=await fetch("https://api.resend.com/domains",{
    headers:{authorization:"Bearer "+env.TEST_RESEND_API_KEY},redirect:"error",signal:AbortSignal.timeout(10000)});
  assert.ok(response.ok);
  assert.ok((await response.json()).data.some(item=>item.status==="verified" && item.name===env.TEST_RESEND_DOMAIN));
});
