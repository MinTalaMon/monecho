import { Browse } from "@/components/catalog/browse";

export default async function Category(props: PageProps<"/categories/[slug]">) {
  const [{slug},query] = await Promise.all([props.params,props.searchParams]);
  return <Browse slug={slug} query={query}/>;
}
