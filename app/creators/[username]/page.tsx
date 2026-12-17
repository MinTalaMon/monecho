import {publicMetadata,publicCreator} from "@/lib/metadata";
export async function generateMetadata({params}:PageProps<"/creators/[username]">){
  const creator=await publicCreator((await params).username);
  return creator?publicMetadata("/creators/"+creator.slug,creator.name+" · MonEcho",creator.biography||"Listen to podcasts by "+creator.name):{};
}
import {ReportButton} from "@/components/community/controls";
import { notFound } from "next/navigation";
import { pageNumber, publishedShows } from "@/lib/catalog";
import { SectionHeader, PodcastGrid, CreatorAvatar, Pagination } from "@/components/catalog/cards";

export default async function Creator(props: PageProps<"/creators/[username]">) {
  const [{ username }, query] = await Promise.all([props.params, props.searchParams]);
  const page = pageNumber(query.page);
  const [creator, shows] = await Promise.all([publicCreator(username), publishedShows({ username, page })]);
  if (!creator) notFound();
  return <><div className="creator-intro">
    <CreatorAvatar creator={creator}/><div><h1 className="page-title">{creator.name}</h1>
    <p className="muted">@{creator.slug}</p></div></div>
    <p className="whitespace-pre-wrap">{creator.biography}</p>
    <ReportButton target="creator" id={creator.id}/>
    <SectionHeader title="Published podcasts"/><PodcastGrid shows={shows.slice(0, 10)}/>
    <Pagination page={page} more={shows.length > 10} query={query}/></>;
}
