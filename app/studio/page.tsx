import { ownedEpisodes, episodeCounts } from "@/lib/episodes";
import { StudioEpisodes } from "@/components/episodes/list";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { dashboardCounts, ownedShows, ownCreator } from "@/lib/catalog";
import { StudioShows } from "@/components/studio/shows";
import { SectionHeader } from "@/components/catalog/cards";

export const metadata = { title: "Creator Studio · MonEcho" };
export default async function Studio(props: PageProps<"/studio">) {
  const user = await requireUser("creator");
  const [creator, counts, shows, episodes, totals] = await Promise.all([ownCreator(user.id), dashboardCounts(user.id), ownedShows({ userId: user.id }), ownedEpisodes(user.id,{sort:"updated"}), episodeCounts(user.id)]);
  return <>
    <h1 className="page-title">Creator Studio</h1>
    {(await props.searchParams).profile === "saved" && <p role="status">Creator profile saved.</p>}
    <div className="section-heading"><h2>Welcome, {creator?.name ?? user.name}</h2>
      <Link className="pill primary" href={creator ? "/studio/podcasts/create" : "/become-creator"}>
        {creator ? "Create podcast" : "Set up creator profile"}
      </Link>
    </div>
    <SectionHeader title="Podcasts" href="/studio/podcasts"/>
    <div className="studio-counts">{Object.entries(counts).map(([label, count]) =>
      <Link key={label} href={label === "total" ? "/studio/podcasts" : `/studio/podcasts?status=${label}`}>
        <span className="capitalize">{label}</span><strong>{count}</strong>
      </Link>)}</div>
    <SectionHeader title="Episodes" href="/studio/episodes"/>
    <div className="studio-counts episode-counts">{Object.entries(totals).map(([label, count]) =>
      <Link key={label} href={label === "total" ? "/studio/episodes" : `/studio/episodes?status=${label}`}>
        <span className="capitalize">{label === "review" ? "Needs validation" : label}</span><strong>{count}</strong>
      </Link>)}</div>
    {episodes.length > 0 && <><SectionHeader title="Recently updated episodes" href="/studio/episodes"/>
      <StudioEpisodes items={episodes.slice(0,3)}/></>}
    <SectionHeader title="Recently updated podcasts" href="/studio/podcasts"/>
    {shows.length ? <StudioShows shows={shows.slice(0, 4)}/> : <p className="muted">Create your first show to start building your podcast library.</p>}
  </>;
}
