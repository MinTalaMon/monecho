import { publishedEpisodes } from "@/lib/episodes";
import { EpisodeList } from "@/components/episodes/list";
import Image from "next/image";
import Link from "next/link";
import { categories, publicCreators, publishedShows } from "@/lib/catalog";
import { FeaturedPodcast } from "@/components/catalog/featured";
import { CategoryCards, CreatorCards, PodcastGrid, SectionHeader } from "@/components/catalog/cards";

export default async function Home() {
  const configured = Boolean(process.env.DATABASE_URL);
  const [shows, people, topics, episodes] = configured
    ? await Promise.all([publishedShows(), publicCreators(), categories(), publishedEpisodes()]) : [[], [], [], []];
  return <>
    <h1 className="sr-only">The Voice of Mon People</h1>
    {shows.length ? <FeaturedPodcast shows={shows.slice(0, 3)}/> :
      <section className="hero">
        <Image src="/art/river.webp" fill priority sizes="100vw" alt="A golden pagoda overlooking a river at sunset"/>
        <div className="hero-copy">
          <div className="eyebrow">MonEcho</div><h2 lang="mnw">ဘာသာမန်</h2>
          <p>Share your stories, history and culture through Mon-language podcasts.</p>
          <Link className="pill primary" href="/become-creator">Become a creator</Link>
        </div>
      </section>}
    <SectionHeader title="Recently published" href="/explore"/>
    {shows.length ? <PodcastGrid shows={shows.slice(0, 5)}/> :
      <p className="muted">{configured ? "No podcasts have been published yet." : "The catalog is currently unavailable."}</p>}
    <SectionHeader title="Latest episodes" href="/search?tab=episodes"/>
    {episodes.length ? <EpisodeList items={episodes.slice(0,5)}/> : <p className="muted">No published episodes yet.</p>}
    {topics.length > 0 && <><SectionHeader title="Browse categories" href="/categories"/><CategoryCards items={topics.slice(0, 6)}/></>}
    {people.length > 0 && <><SectionHeader title="Creators" href="/search?tab=creators"/><CreatorCards items={people.slice(0, 6)}/></>}
  </>;
}
