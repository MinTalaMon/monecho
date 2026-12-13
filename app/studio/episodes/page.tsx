import { ManageEpisodes } from "@/components/episodes/manage";

export default async function Episodes(props: PageProps<"/studio/episodes">) {
  return <ManageEpisodes query={await props.searchParams}/>;
}
