import {expect,it} from "vitest";
import {randomUUID} from "node:crypto";
import {commandSchema} from "../../lib/community/schema";
import {commentLimit} from "../../lib/community/options";

it("rejects spoofed owners, additional visibility, malformed comments, reports and playlist offsets",()=>{
  const id=randomUUID(),requestId=randomUUID();
  const comment={action:"comment",id,requestId,content:"လိက်မန်"};
  expect(commandSchema.safeParse(comment).success).toBe(true);
  for(const value of [{...comment,user_id:id},{...comment,content:"  "},{...comment,content:"a".repeat(commentLimit+1)},
    {...comment,content:"a\u0000"},{...comment,id:"disallowed"},{action:"follow",id,active:"true"},
    {action:"createList",title:"test",description:"",visibility:"public"},
    {action:"moveEntry",id,entry:requestId,direction:2},{action:"report",target:"user",reason:"Spam",id,description:""}]) {
    expect(commandSchema.safeParse(value).success).toBe(false);
  }
});
