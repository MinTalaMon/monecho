import { expect,it } from "vitest";
import { progressAt, timeLabel } from "../../lib/listening";

it("applies the completion boundary without mistaking a rewind for completion",()=>{
  expect(progressAt(94.99,100,false,1).completed).toBe(false);
  expect(progressAt(95,100,false,2).completed).toBe(true);
  expect(progressAt(0,100,false,3).completed).toBe(false);
  expect(progressAt(92,100,true,4)).toEqual({position:100,completed:true,at:4});
});

it("formats time for short and long episodes",()=>{
  expect(timeLabel(0)).toBe("0:00");
  expect(timeLabel(3723.7)).toBe("1:02:03");
});
