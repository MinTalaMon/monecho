import {emailConfigured} from "../../lib/email";
import {describe,it,expect,vi} from "vitest";
import {contentPolicy,siteOrigin,mediaSource} from "../../lib/site";
import {operationalFailure} from "../../lib/log";
import {signAudio} from "../../lib/audio-storage";

describe("production boundaries",()=>{
  it("limits canonical origins and isolates the loopback media exception",()=>{
    for(const origin of ["http://example.test","https://user@example.test","https://example.test/other","file:///src","invalid"])
      expect(()=>siteOrigin(origin)).toThrow();
    expect(siteOrigin("https://example.test/")).toBe("https://example.test");
    const settings={...process.env,MONECHO_TEST:"loopback",R2_BUCKET_NAME:"in-memory-test-only",BETTER_AUTH_URL:"https://example.test",R2_ACCOUNT_ID:""};
    expect(mediaSource(settings)).toBe("");
    expect(contentPolicy("abc",false,"")).not.toContain("unsafe-eval");
  });
  it("keeps account delivery on the provider except for the isolated sink",()=>{
    vi.stubEnv("RESEND_API_KEY",crypto.randomUUID());
    vi.stubEnv("EMAIL_FROM","accounts@example.test");
    vi.stubEnv("RESEND_BASE_URL","https://example.test");
    try{
      expect(emailConfigured()).toBe(false);
      vi.stubEnv("RESEND_BASE_URL","http://127.0.0.1:3180");
      vi.stubEnv("MONECHO_TEST","loopback");
      expect(emailConfigured()).toBe(false);
      vi.stubEnv("RESEND_API_KEY","test-local-mail-only");
      expect(emailConfigured()).toBe(true);
    }finally{vi.unstubAllEnvs();}
  });
  it("drops raw errors and keeps diagnostic codes",()=>{
    const log=vi.spyOn(console,"error").mockImplementation(()=>{});
    try{
      operationalFailure("database",Object.assign(new Error("sensitive detail"),{code:"ECONNREFUSED"}));
      expect(JSON.parse(log.mock.calls[0][0])).toMatchObject({area:"database",code:"ECONNREFUSED"});
      expect(log.mock.calls[0][0]).not.toContain("sensitive");
    }finally{log.mockRestore();}
  });
  it("binds upload size, MIME and create-only headers and limits signed grants",async()=>{
    vi.stubEnv("R2_ACCOUNT_ID","a".repeat(32));vi.stubEnv("R2_BUCKET_NAME","lab-bucket");
    vi.stubEnv("R2_ACCESS_KEY_ID",crypto.randomUUID());vi.stubEnv("R2_SECRET_ACCESS_KEY",crypto.randomUUID());
    try{
      const id=crypto.randomUUID()+".mp3";
      const put=new URL(await signAudio("incoming/"+id,83200));
      const get=new URL(await signAudio("audio/"+id));
      expect(put.searchParams.get("X-Amz-Expires")).toBe("600");
      expect(put.searchParams.get("X-Amz-SignedHeaders")).toContain("content-length;content-type;host;if-none-match");
      expect(get.searchParams.get("X-Amz-Expires")).toBe("300");
      expect(get.pathname).toBe("/lab-bucket/audio/"+id);
      await expect(signAudio("incoming/"+id)).rejects.toMatchObject({status:400});
      await expect(signAudio("audio/"+id,83200)).rejects.toMatchObject({status:400});
    }finally{vi.unstubAllEnvs();}
  });
});
