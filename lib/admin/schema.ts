import {z} from "zod";

const id=z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
const version=z.string().regex(/^\d{1,10}$/);
const clean=(length:number)=>z.string().trim().normalize().max(length).refine(s=>!/[\p{Cs}\u0000]/u.test(s));
const reason=clean(500).refine(s=>s.length>=3 && !/(?:https?:|postgres(?:ql)?:|password|bearer |secret|token|api[_ -]?key|x-amz-|[a-z0-9_+\/=-]{32,}|[^\s]+@[^\s]+)/i.test(s));
const base={id,version,reason,confirmed:z.literal(true)};
const related={report:z.uuid().optional(),reportVersion:version.optional()};
const category={name:clean(80).refine(Boolean),slug:z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80),
  description:clean(500),order:z.union([z.number(),z.string().regex(/^\d{1,5}$/)]).transform(Number).pipe(z.number().int().min(0).max(99999))};
export const command=z.discriminatedUnion("action",[
  z.strictObject({...base,...related,action:z.enum(["suspendAccount","restoreAccount","warn"])}),
  z.strictObject({...base,action:z.literal("role"),role:z.enum(["user","creator","admin"])}),
  z.strictObject({...base,...related,action:z.enum(["restrictCreator","suspendCreator","restoreCreator"])}),
  z.strictObject({...base,...related,action:z.enum(["restrictPodcast","restorePodcast","restrictEpisode","restoreEpisode","hideComment","restoreComment"])}),
  z.strictObject({...base,action:z.literal("feature"),order:category.order}),
  z.strictObject({...base,action:z.literal("unfeature")}),
  z.strictObject({...base,action:z.literal("assign"),assignee:id.optional()}),
  z.strictObject({...base,action:z.literal("note"),note:clean(1500).refine(Boolean)}),
  z.strictObject({...base,action:z.enum(["resolve","dismiss"])}),
  z.strictObject({action:z.literal("createCategory"),reason,confirmed:z.literal(true),...category}),
  z.strictObject({...base,action:z.literal("editCategory"),...category}),
  z.strictObject({...base,action:z.enum(["archiveCategory","activateCategory"])}),
  z.strictObject({...base,action:z.enum(["openOnboarding","closeOnboarding"])}),
]);
export type Command=z.infer<typeof command>;
export type Actor={id:string;sessionId:string};
