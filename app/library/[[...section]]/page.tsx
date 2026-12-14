import { ListeningHistory } from "@/components/player/history-list";
import { requireUser } from "@/lib/session";
import { notFound } from "next/navigation";
import Link from "next/link";
import { EmptyState } from "@/components/catalog/cards";

const sections = [
  ["following", "Following", "Podcast follows will appear here when community features launch."],
  ["saved", "Saved Episodes", "Saved episodes will appear here when bookmarking is available."],
  ["history", "Listening History", ""],
];

export default async function Library(props: PageProps<"/library/[[...section]]">) {
  await requireUser();
  const { section } = await props.params;
  const current = sections.find(([key]) => key === section?.join("/"));
  if (section && !current) notFound();
  return <>
    <h1 className="page-title">Library</h1>
    <nav className="filters" aria-label="Library">
      {sections.map(([key, label]) => <Link key={key} href={`/library/${key}`} aria-current={current?.[0] === key ? "page" : undefined}>{label}</Link>)}
    </nav>
    {current?.[0]==="history" ? <ListeningHistory/> : <EmptyState>{current?.[2] ?? "Your library is empty. Explore the catalog."}</EmptyState>}
  </>;
}
