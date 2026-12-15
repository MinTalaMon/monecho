import { z } from "zod";
import { commentLimit, reasons } from "./options";

const id=z.uuid();
const text=(max:number)=>z.string().trim().normalize().max(max).refine(x=>!/[\p{Cs}\u0000]/u.test(x));
const content=text(commentLimit).refine(value=>value.length>0);
const title=text(100).refine(value=>value.length>0);
const description=text(500);
export const commandSchema=z.discriminatedUnion("action",[
  z.strictObject({action:z.enum(["follow","like","save"]),id,active:z.boolean()}),
  z.strictObject({action:z.literal("comment"),id,content,parent:id.optional(),requestId:id}),
  z.strictObject({action:z.literal("editComment"),id,content}),
  z.strictObject({action:z.enum(["deleteComment","hide","restore"]),id}),
  z.strictObject({action:z.literal("report"),id,target:z.enum(["comment","podcast","episode","creator"]),
    reason:z.enum(reasons),description:text(1000)}),
  z.strictObject({action:z.literal("createList"),title,description,episode:id.optional()}),
  z.strictObject({action:z.literal("editList"),id,title,description}),
  z.strictObject({action:z.literal("deleteList"),id}),
  z.strictObject({action:z.literal("addEntry"),id,episode:id}),
  z.strictObject({action:z.literal("removeEntry"),id,entry:id}),
  z.strictObject({action:z.literal("moveEntry"),id,entry:id,direction:z.union([z.literal(-1),z.literal(1)])}),
  z.strictObject({action:z.enum(["read","dismiss"]),id}),
  z.strictObject({action:z.literal("readAll")}),
]);
export type Command=z.infer<typeof commandSchema>;
export type Actor={id:string;role:string};
