import {publicMetadata} from "@/lib/metadata";
import {getPool} from "@/lib/db";
export async function generateMetadata({params}:PageProps<"/categories/[slug]">){
  const {slug}=await params;
  const topic=(await getPool().query<{name:string;description:string}>("SELECT name,description FROM categories WHERE slug=$1 AND is_active",[slug])).rows[0];
  return topic?publicMetadata("/categories/"+slug,topic.name+" · MonEcho",topic.description||"Browse "+topic.name+" podcasts on MonEcho."):{};
}
import { Browse } from "@/components/catalog/browse";

export default async function Category(props: PageProps<"/categories/[slug]">) {
  const [{slug},query] = await Promise.all([props.params,props.searchParams]);
  return <Browse slug={slug} query={query}/>;
}
