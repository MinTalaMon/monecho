import {it,expect} from "vitest";
import {testDatabase} from "../database";
it("rejects ambiguous or non-test targets before connecting",()=>{
  const url="postgresql://monecho_test:"+crypto.randomUUID()+"@127.0.0.1:42780/monecho_test";
  expect(testDatabase(url)).toBe(url);
  for(const value of ["",url+"?host=other",url.replace("42780","5432"),url.replace("127.0.0.1","example.com"),url.slice(0,-5)])
    expect(()=>testDatabase(value)).toThrow();
});
