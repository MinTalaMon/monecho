import { Browse } from "@/components/catalog/browse";

export const metadata = { title: "Explore · MonEcho" };

export default async function Explore(props: PageProps<"/explore">) {
  return <Browse query={await props.searchParams}/>;
}
