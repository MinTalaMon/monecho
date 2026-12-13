import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { publishedEpisodes } from "@/lib/episodes";
import { SectionHeader } from "@/components/catalog/cards";
import { ShareButton } from "@/components/catalog/share";
import { EpisodeInfo, EpisodeList } from "@/components/episodes/list";
import { AudioPreview } from "@/components/episodes/preview";

export default async function EpisodePage(props: PageProps<"/episodes/[id]">) {
  const [item] = await publishedEpisodes({id:(await props.params).id});
  if (!item) notFound();
  const related = await publishedEpisodes({podcast:item.podcastId, exclude:item.id});
  return <>
    <section className="details">
      {item.art && <Image src={item.art} width={300} height={300} alt={item.title + " artwork"} unoptimized priority/>}
      <div className="w-full">
        <Link href={"/podcasts/" + item.podcastSlug}>{item.podcast}</Link> · <Link href={"/creators/" + item.username}>{item.creator}</Link>
        <h1 lang="mnw">{item.title}</h1>
        <EpisodeInfo item={item}/>
        <AudioPreview id={item.id} title={item.title}/>
        <p className="whitespace-pre-wrap" lang="mnw">{item.description}</p>
        <div className="actions"><ShareButton/></div>
      </div>
    </section>
    <SectionHeader title="More from this podcast"/>
    {related.length ? <EpisodeList items={related.slice(0,4)}/> : <p className="muted">No other episodes yet.</p>}
  </>;
}
