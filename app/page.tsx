import { ArrowRight, Podcast, AudioLines } from "lucide-react";
import {publicMetadata} from "@/lib/metadata";
import {libraryEpisodes} from "@/lib/community/library";
import { ListeningHistory } from "@/components/player/history-list";
import { publishedEpisodes } from "@/lib/episodes";
import { EpisodeList } from "@/components/episodes/list";
import Image from "next/image";
import Link from "next/link";
import { currentUser } from "@/lib/session";
import { activity, recommendations } from "@/lib/discovery";
import { publicTopics, publishedShows } from "@/lib/catalog";
import { FeaturedPodcast } from "@/components/catalog/featured";
import { CategoryCards, CreatorCards, PodcastGrid, SectionHeader } from "@/components/catalog/cards";

export function generateMetadata(){
  return publicMetadata("/","MonEcho — The Voice of Mon People","Discover and listen to Mon-language podcasts, stories and conversations for Mon communities worldwide.");
}

export default async function Home() {
  const configured = Boolean(process.env.DATABASE_URL);
  const [shows, featured, topics, episodes, trends, user] = configured
    ? await Promise.all([publishedShows({limit:13}), publishedShows({featured:true,limit:3}), publicTopics(),
        publishedEpisodes({limit:5}), activity(), currentUser()])
    : [[], [], [], [], null, null] as const;
  const spotlight = featured.slice(0,3);
  const trending = trends?.shows ?? [];
  const highlights = [...spotlight,...trending];
  const recent = shows.filter(show=>!highlights.some(item=>item.id===show.id)).slice(0,5);
  const picks = shows.length ? await recommendations(user?.id ?? null,[...highlights,...recent].map(show=>show.id)) : null;
  const fromFollowing=user ? await libraryEpisodes(user.id,"feed") : null;
  const browse = [...topics].sort((a,b)=>b.shows-a.shows).slice(0,6);
  return <>
    <h1 className="sr-only">The Voice of Mon People</h1>
    {spotlight.length ? <FeaturedPodcast shows={spotlight}/> : !shows.length &&
      <section className="hero welcome">
        <div className="river-art"><Image src="/art/river.webp" fill preload sizes="100vw" alt="A golden pagoda overlooking a river at sunset"/></div>
        <div className="hero-copy">
          <div className="eyebrow">MonEcho</div><h2 lang="mnw">ဘာသာမန်</h2>
          <p>Share your stories, history and culture through Mon-language podcasts.</p>
          <Link className="pill primary" href="/become-creator">Become a creator <ArrowRight size={18} aria-hidden="true"/></Link>
        </div>
      </section>}
    <ListeningHistory compact/>
    {!!fromFollowing?.items.length && <><SectionHeader title="New from podcasts you follow" href="/library/following?tab=feed"/><EpisodeList items={fromFollowing.items.slice(0,4)}/></>}
    {!!trending.length && <><SectionHeader title="Trending podcasts"/><PodcastGrid shows={trending}/></>}
    {(recent.length>0 || !shows.length) && <>
      <SectionHeader title="Recently published" href="/explore"/>
      {recent.length ? <PodcastGrid shows={recent}/> :
        <p className="muted catalog-empty"><Podcast size={20} aria-hidden="true"/>{configured ? "No podcasts have been published yet." : "The catalog is currently unavailable."}</p>}
    </>}
    <SectionHeader title="Latest episodes" href="/search?tab=episodes&sort=newest"/>
    {episodes.length ? <EpisodeList items={episodes.slice(0,5)}/> : <p className="muted catalog-empty"><AudioLines size={20} aria-hidden="true"/>No published episodes yet.</p>}
    {!!picks?.shows.length && <><SectionHeader title={picks.personal ? "Recommended for you" : "Discover more podcasts"}/>
      <PodcastGrid shows={picks.shows}/></>}
    {browse.length>0 && <><SectionHeader title="Browse categories" href="/categories"/><CategoryCards items={browse}/></>}
    {!!trends?.people.length && <><SectionHeader title={trends.popular ? "Popular creators" : "Creators"} href="/search?tab=creators"/>
      <CreatorCards items={trends.people}/></>}
  </>;
}
