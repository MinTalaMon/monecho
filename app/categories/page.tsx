import {publicMetadata} from "@/lib/metadata";
import { publicTopics } from "@/lib/catalog";
import { CategoryCards } from "@/components/catalog/cards";

export function generateMetadata(){return publicMetadata("/categories","Categories · MonEcho","Browse podcasts by Mon language, history, culture and other topics.");}
export default async function Categories() {
  const items = await publicTopics();
  return <><h1 className="page-title">Browse categories</h1>
    {items.length ? <CategoryCards items={items} detailed/> : <p>No active categories yet.</p>}</>;
}
