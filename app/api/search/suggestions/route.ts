import { suggestions } from "../../../../lib/search";
import { allowSuggestions } from "../../../../lib/search-limit";
import { suggestionMinimum, term } from "../../../../lib/validations/search";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  const values = new URL(request.url).searchParams.getAll("q");
  const query = term.safeParse(values.length===1 ? values[0] : null);
  if (!query.success || Array.from(query.data).length < suggestionMinimum)
    return Response.json({error:"Invalid search term."},{status:400,headers});
  if (!allowSuggestions()) return Response.json({error:"Too many searches. Try again in a minute."},
    {status:429,headers:{...headers,"Retry-After":"60"}});
  try {
    return Response.json({items:await suggestions(query.data)},{headers});
  } catch {
    return Response.json({error:"Suggestions are temporarily unavailable."},{status:503,headers});
  }
}
