// No request, URL, free-form exception message, SQL, headers or identity enters this record.
export function operationalFailure(area:"database"|"auth"|"storage"|"upload"|"community"|"admin"|"playback"|"cleanup"|"search"|"analytics"|"catalog"|"history",error?:unknown){
  const code=error instanceof Error && "code" in error && typeof error.code==="string" &&
    /^(?:[0-9A-Z]{5}|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND)$/.test(error.code)?error.code:"unavailable";
  console.error(JSON.stringify({time:new Date().toISOString(),level:"error",area,code}));
}
