// Only a dedicated, loopback PostgreSQL test role and database are accepted.
// Disallow connection-string options that can override the parsed host or database.
export function testDatabase(value=process.env.TEST_DATABASE_URL) {
  if(value && /^postgresql:\/\/monecho_test:[a-zA-Z0-9_-]{16,128}@127\.0\.0\.1:[0-9]{4,5}\/monecho_test$/.test(value)
    && new URL(value).port!=="5432") return value;
  throw new Error("Use the disposable PostgreSQL cluster from npm run test:isolated.");
}

export function runtimeDatabase() {
  const url=new URL(testDatabase());
  const password=process.env.MONECHO_RUNTIME_PASSWORD;
  if(!password || !/^[a-f0-9]{32}$/.test(password)) throw new Error("Test runtime role is missing.");
  url.username="monecho_runtime";
  url.password=password;
  return url.href;
}
