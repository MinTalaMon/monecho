import { describe,it,expect } from "vitest";
import { advance,type State,type Sample } from "../../lib/analytics/playback";
import { period,filters,comparison } from "../../lib/analytics/filters";
import { batchSchema } from "../../lib/analytics/events";
import { csv } from "../../lib/analytics/csv";
import type { Report } from "../../lib/analytics/report";

function play(duration=100000,rate=1) {
  const state:State={sequence:0,position:0,elapsed:0,active:0,rate:1,running:false,qualified:false,
    completed:false,ended:false,coverage:[],segments:0,duration};
  function push(kind:Sample["kind"],position:number,elapsed:number,speed=rate) {
    advance(state,{kind,position,elapsed,rate:speed,sequence:state.sequence+1},elapsed);
  }
  push("start",0,0);
  return {state,push};
}

describe("playback evidence",()=>{
  it("requires 30 active seconds and excludes pauses and buffering",()=>{
    const {state,push}=play();
    push("pause",5000,5000);
    push("resume",5000,30000);
    push("buffer",14000,39000);
    push("resume",14000,60000);
    push("progress",29999,75999);
    expect(state.qualified).toBe(false);
    push("progress",30000,76000);
    expect(state).toMatchObject({active:30000,qualified:true,completed:false,segments:7});
  });
  it("keeps skips out of completion and repeated segments out of unique coverage",()=>{
    const {state,push}=play();
    push("progress",40000,40000);
    push("seek",60000,41000);
    push("resume",60000,42000);
    push("progress",100000,82000);
    push("seek",0,83000);
    push("resume",0,84000);
    push("end",40000,124000);
    expect(state).toMatchObject({active:120000,qualified:true,completed:false,segments:975});
    expect(state.coverage).toEqual([[0,40000],[60000,100000]]);
  });
  it("uses distinct media coverage for short episodes and respects rate changes",()=>{
    const {state,push}=play(20000,2);
    push("rate",16000,8000,0.5);
    expect(state.qualified).toBe(false);
    push("progress",18000,12000,0.5);
    expect(state).toMatchObject({active:12000,qualified:true,completed:false});
    push("end",19000,14000,0.5);
    expect(state.completed).toBe(true);
  });
  it("seeking straight to the end does not qualify",()=>{
    const {state,push}=play(10000);
    push("seek",10000,5);
    push("end",10000,6);
    expect(state).toMatchObject({active:0,qualified:false,completed:false});
  });
  it("rejects jumps, future positions, invalid rates and ownership claims",()=>{
    const {push}=play();
    expect(()=>push("progress",60000,500)).toThrow();
    expect(()=>push("progress",100001,120000)).toThrow();
    const valid={session:crypto.randomUUID(),episode:crypto.randomUUID(),
      events:[{sequence:1,kind:"start",position:0,elapsed:0,rate:1}]};
    expect(batchSchema.safeParse(valid).success).toBe(true);
    expect(batchSchema.safeParse({...valid,user:"spoofed"}).success).toBe(false);
    expect(batchSchema.safeParse({...valid,events:[{...valid.events[0],rate:5}]}).success).toBe(false);
  });
});
it("uses UTC dates and equal preceding periods without dividing by zero",()=>{
  const dates=(q:object)=>period(filters(q),"2023-01-01",new Date("2024-03-01T01:10:00+06:30"));
  expect(dates({})).toMatchObject({previous:"2024-01-01",from:"2024-01-31",to:"2024-02-29",until:"2024-03-01"});
  expect(dates({range:"all"}).unit).toBe("month");
  expect(dates({range:"custom",from:"2023-10-01",to:"2024-01-01"}).unit).toBe("week");
  expect(()=>dates({range:"custom",from:"2024-02-12",to:"2024-02-11"})).toThrow();
  expect(()=>dates({range:"custom",from:"2024-02-30",to:"2024-03-01"})).toThrow();
  expect(comparison(3,2)).toBe("+50%");
  expect(comparison(4,0)).toBe("New activity");
  expect(comparison(null,0)).toBe("Unavailable");
});
it("escapes CSV formulas, quotes and newlines without including private fields",()=>{
  const row={title:'  =1+"2"\nမန်',podcast:"@x",user_id:"private"};
  const data={dates:{},current:{},totals:{},episodes:[row],podcasts:[]} as unknown as Report;
  const output=csv(data);
  expect(output).toContain(`"'  =1+""2""\nမန်"`);
  expect(output).toContain(`"'@x"`);
  expect(output).not.toContain("private");
});
