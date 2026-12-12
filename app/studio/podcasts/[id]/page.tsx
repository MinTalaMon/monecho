import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { ownedShows } from "@/lib/catalog";
import { StudioShows } from "@/components/studio/shows";

export default async function ManagePodcast(props: PageProps<"/studio/podcasts/[id]">) {
  const user = await requireUser("creator");
  const { id } = await props.params;
  const [show] = await ownedShows({ userId: user.id, id });
  if (!show) notFound();
  return <><h1 className="page-title">Manage podcast</h1>
    {(await props.searchParams).saved === "1" && <p role="status">Podcast saved.</p>}
    <StudioShows shows={[show]} detail/></>;
}
