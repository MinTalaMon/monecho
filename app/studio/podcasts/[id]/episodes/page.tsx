import { ManageEpisodes } from "@/components/episodes/manage";

export default async function Episodes(props: PageProps<"/studio/podcasts/[id]/episodes">) {
  return <ManageEpisodes query={await props.searchParams} podcast={(await props.params).id}/>;
}
