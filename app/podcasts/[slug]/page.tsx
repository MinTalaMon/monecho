import {StructuredData} from "@/components/catalog/structured-data";
import {publicMetadata,publicShow} from "@/lib/metadata";
export async function generateMetadata({params}:PageProps<"/podcasts/[slug]">){
  const show=await publicShow((await params).slug);
  return show?publicMetadata("/podcasts/"+show.slug,show.title+" · MonEcho",show.description,show.art):{};
}
import {EngagementControls,ReportButton} from "@/components/community/controls";
import { TrackButton } from "@/components/player/buttons";
import { publishedEpisodes } from "@/lib/episodes";
import { EpisodeList } from "@/components/episodes/list";
import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { pageNumber } from "@/lib/catalog";
import { ShareButton } from "@/components/catalog/share";
import { Pagination, SectionHeader } from "@/components/catalog/cards";

export default async function PodcastPage(props: PageProps<"/podcasts/[slug]">) {
  const { slug } = await props.params;
  const show = await publicShow(slug);
  if (!show?.art) notFound();
  const query = await props.searchParams;
  const page = pageNumber(query.page);
  const oldest = query.sort === "oldest";
  const items = await publishedEpisodes({ podcast:show.id, page, sort:oldest ? "oldest" : "newest" });
  return <>
    <StructuredData path={"/podcasts/"+show.slug} title={show.title} art={show.art} description={show.description} creator={show.creator} username={show.username}/>
    <section className="details">
      <Image src={show.art} alt={show.title + " cover"} width={300} height={300} unoptimized preload/>
      <div>
        <div className="flex flex-wrap gap-3">{show.categories.map(item =>
          <Link key={item.id} href={`/categories/${item.slug}`}>{item.name}</Link>)}</div>
        <h1 lang="mnw">{show.title}</h1>
        <Link href={`/creators/${show.username}`}>{show.creator}</Link> · Mon
        <p lang="mnw" className="whitespace-pre-wrap">{show.description}</p>
        <div className="actions">{show.latest && <TrackButton track={show.latest} variant="latest"/>}<ShareButton/><ReportButton id={show.id} target="podcast"/></div>
        <EngagementControls id={show.id} title={show.title} show detail/>
      </div>
    </section>
    <SectionHeader title="Episodes"/>
    <nav className="filters" aria-label="Episode order">
      <Link href="?sort=newest" aria-current={!oldest ? "page" : undefined}>Newest</Link>
      <Link href="?sort=oldest" aria-current={oldest ? "page" : undefined}>Oldest</Link>
    </nav>
    {items.length ? <EpisodeList items={items.slice(0,10)}/> : <p className="muted">No episodes have been published yet.</p>}
    <Pagination page={page} query={query} more={items.length > 10}/>
  </>;
}
