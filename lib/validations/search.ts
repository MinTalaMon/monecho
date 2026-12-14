import { z } from "zod";

export const tabs = ["all", "podcasts", "episodes", "creators", "categories"] as const;
export const sorts = ["relevance", "newest", "oldest", "alphabetical"] as const;
export { suggestionMinimum } from "../search-options";
export const pageLimit = 1000;
export const pageSize = z.coerce.number().int().min(1).max(50).catch(20).parse(process.env.SEARCH_PAGE_SIZE);

export const term = z.string().max(100)
  .refine(value => !/[\p{Cc}\p{Cs}\uFFFD]/u.test(value))
  .transform(value => value.normalize("NFC").trim().replace(/\s+/gu, " "));
export const searchSchema = z.object({
  q: term.default(""),
  tab: z.enum(tabs).default("all"),
  category: z.string().max(80).regex(/^([a-z0-9-]+)?$/).default(""),
  page: z.string().regex(/^[1-9]\d{0,3}$/).transform(Number).pipe(z.number().max(pageLimit)).default(1),
  sort: z.enum(sorts).default("relevance"),
});
export type SearchFilter = z.output<typeof searchSchema>;
export type Kind = Exclude<SearchFilter["tab"], "all">;
export type Suggestion = { kind: Kind; label: string; href: string };
