import {describe,it,expect} from "vitest";
import {command} from "../../lib/admin/schema";

describe("admin decisions",()=>{
  const base={action:"suspendAccount",confirmed:true,id:"member",version:"101",reason:"Repeated violations"};
  it("rejects identity overrides, extra fields, missing confirmation and stale token formats",()=>{
    for(const fields of [{actor:"chosen"},{role:"admin"},{confirmed:false},{version:"-1"},{reason:""}])
      expect(command.safeParse({...base,...fields}).success).toBe(false);
  });
  it("rejects private identifiers and credential-like data in audit reasons",()=>{
    for(const reason of ["https://example.test/path","postgres://local","Bearer example","person@example.test","x-amz-signature","a".repeat(50)])
      expect(command.safeParse({...base,reason}).success).toBe(false);
  });
  it("limits ordering to explicit integers",()=>{
    for(const order of ["",null,true,-1,1.5,100000])
      expect(command.safeParse({...base,action:"feature",order}).success).toBe(false);
    expect(command.parse({...base,action:"feature",order:"0"})).toMatchObject({order:0});
  });
});
