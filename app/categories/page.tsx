import { publicTopics } from "@/lib/catalog";
import { CategoryCards } from "@/components/catalog/cards";

export const metadata = { title: "Categories · MonEcho" };
export default async function Categories() {
  const items = await publicTopics();
  return <><h1 className="page-title">Browse categories</h1>
    {items.length ? <CategoryCards items={items} detailed/> : <p>No active categories yet.</p>}</>;
}
