import {publicMetadata} from "@/lib/metadata";
import { Browse } from "@/components/catalog/browse";

export function generateMetadata(){return publicMetadata("/explore","Explore · MonEcho","Explore featured Mon podcasts, new episodes and creators by category.");}

export default async function Explore(props: PageProps<"/explore">) {
  return <Browse query={await props.searchParams}/>;
}
