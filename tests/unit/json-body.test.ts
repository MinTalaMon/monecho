import {expect,it} from "vitest";
import {jsonBody} from "../../lib/json-body";

function request(body:BodyInit,type="application/json") {
  return new Request("https://example.test/",{method:"POST",body,headers:{"content-type":type},duplex:"half"} as RequestInit);
}

it("counts UTF-8 bytes, validates JSON media types and preserves Mon text",async()=>{
  const value=JSON.stringify({q:"မန်"});
  const bytes=Buffer.byteLength(value);
  await expect(jsonBody(request(value,"Application/JSON; charset=UTF-8"),bytes)).resolves.toEqual({q:"မန်"});
  await expect(jsonBody(request(value),bytes-1)).rejects.toMatchObject({status:413});
  await expect(jsonBody(request(value,"application/jsonx"))).rejects.toMatchObject({status:415});
  await expect(jsonBody(request(new Uint8Array([34,255,34])))).rejects.toMatchObject({status:400});
});

it("distinguishes interrupted reads from server failures",async()=>{
  const stream=new ReadableStream({start(c){c.error(new DOMException("transport","AbortError"));}});
  await expect(jsonBody(request(stream))).rejects.toMatchObject({status:400,message:"Request interrupted."});
  const failed=new ReadableStream({start(c){c.error(new Error("server fault"));}});
  await expect(jsonBody(request(failed))).rejects.toThrow("server fault");
});
