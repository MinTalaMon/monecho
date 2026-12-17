export function siteOrigin(value=process.env.BETTER_AUTH_URL) {
  const url=URL.parse(value??"");
  if(!url || (url.protocol!=="https:" && !(url.protocol==="http:" && ["localhost","127.0.0.1","[::1]"].includes(url.hostname)))
    || url.username || url.password || url.href!==url.origin+"/") throw new Error("Configure a valid site origin.");
  return url.origin;
}
export function mediaSource(env:NodeJS.ProcessEnv=process.env) {
  if(env.MONECHO_TEST==="loopback" && env.R2_BUCKET_NAME==="in-memory-test-only" &&
    /^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(env.BETTER_AUTH_URL??"") && env.MONECHO_TEST_MEDIA_ORIGIN &&
    /^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(env.MONECHO_TEST_MEDIA_ORIGIN)) return env.MONECHO_TEST_MEDIA_ORIGIN;
  return /^[0-9a-f]{32}$/.test(env.R2_ACCOUNT_ID??"")?"https://"+env.R2_ACCOUNT_ID+".r2.cloudflarestorage.com":"";
}
export function contentPolicy(nonce:string,dev:boolean,media=mediaSource()) {
  return ["default-src 'self'","base-uri 'none'","object-src 'none'","frame-ancestors 'none'","form-action 'self'",
    "script-src 'self' 'nonce-"+nonce+"' 'strict-dynamic'"+(dev?" 'unsafe-eval'":""),
    "style-src 'self' 'unsafe-inline'","img-src 'self' data: blob: https:","font-src 'self'",
    "media-src 'self' "+media,"connect-src 'self' "+media+(dev?" ws: wss:":"")].join("; ");
}
