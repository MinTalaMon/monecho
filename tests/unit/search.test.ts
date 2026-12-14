import { expect, it, vi } from "vitest";
import { budget } from "../../lib/search-limit";
import { searchSchema } from "../../lib/validations/search";
import { GET } from "../../app/api/search/suggestions/route";

it("normalizes mixed Mon text, preserving marks and literal punctuation",()=>{
  expect(searchSchema.parse({q:"  ယေန်သၞာၚ်မန်   Cafe\u0301 %_ "})).toEqual({
    q:"ယေန်သၞာၚ်မန် Café %_",page:1,tab:"all",sort:"relevance",category:"",
  });
  for (const input of [{q:"x".repeat(101)},{q:["a","b"]},{q:"\u0000"},{q:"\ud800"},{q:"\uFFFD"},
    {sort:"title; SELECT"},{tab:"private"},{page:"1001"},{category:"a'"}]) {
    expect(searchSchema.safeParse(input).success).toBe(false);
  }
});

it("rejects missing, short, duplicate and malformed suggestion input without a database",async()=>{
  for(const query of ["","?q=x","?q=xx&q=yy","?q=%00x","?q=%ffx","?q="+"x".repeat(101)]) {
    const result=await GET(new Request("http://localhost/api/search/suggestions"+query));
    expect(result.status).toBe(400);
    expect(result.headers.get("Cache-Control")).toContain("no-store");
  }
});

it("limits search requests and resets the budget after one minute",()=>{
  vi.useFakeTimers();
  try {
    const allow=budget(2);
    expect([allow(),allow(),allow()]).toEqual([true,true,false]);
    vi.advanceTimersByTime(60_000);
    expect(allow()).toBe(true);
  } finally { vi.useRealTimers(); }
});
