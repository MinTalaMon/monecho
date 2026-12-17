import {StructuredData} from "@/components/catalog/structured-data";
import {publicMetadata,publicTrack} from "@/lib/metadata";
export async function generateMetadata({params}:PageProps<"/episodes/[id]">){
  const item=await publicTrack((await params).id);
  return item?publicMetadata("/episodes/"+item.id,item.title+" · "+item.podcast+" · MonEcho",item.description,item.art):{};
}
import {Suspense} from "react";
import {EngagementControls,ReportButton} from "@/components/community/controls";
import {Discussion} from "@/components/community/discussion";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { publishedEpisodes } from "@/lib/episodes";
import { SectionHeader } from "@/components/catalog/cards";
import { ShareButton } from "@/components/catalog/share";
import { EpisodeInfo, EpisodeList } from "@/components/episodes/list";
import { TrackButton, TrackProgress } from "@/components/player/buttons";
import { trackOf } from "@/lib/listening";

export default async function EpisodePage(props: PageProps<"/episodes/[id]">) {
  const item = await publicTrack((await props.params).id);
  if (!item) notFound();
  const related = await publishedEpisodes({podcast:item.podcastId, exclude:item.id,limit:4});
  return <>
    <StructuredData path={"/episodes/"+item.id} title={item.title} art={item.art} creator={item.creator} username={item.username}
      description={item.description} episode={{show:item.podcast,slug:item.podcastSlug,date:item.published,seconds:item.seconds}}/>
    <section className="details">
      {item.art && <Image src={item.art} width={300} height={300} alt={item.title + " artwork"} unoptimized preload/>}
      <div className="w-full">
        <Link href={"/podcasts/" + item.podcastSlug}>{item.podcast}</Link> · <Link href={"/creators/" + item.username}>{item.creator}</Link>
        <h1 lang="mnw">{item.title}</h1>
        <EpisodeInfo item={item}/>
        <TrackProgress track={trackOf(item)}/>
        <div className="my-4"><TrackButton track={trackOf(item)} variant="detail"/></div>
        <p className="whitespace-pre-wrap" lang="mnw">{item.description}</p>
        <EngagementControls id={item.id} title={item.title} detail/>
        <div className="actions"><ShareButton/><ReportButton id={item.id} target="episode"/></div>
      </div>
    </section>
    <Suspense fallback={<p role="status">Loading comments…</p>}>
      <Discussion episode={item.id} query={await props.searchParams}/>
    </Suspense>
    <SectionHeader title="More from this podcast"/>
    {related.length ? <EpisodeList items={related.slice(0,4)}/> : <p className="muted">No other episodes yet.</p>}
  </>;
}
