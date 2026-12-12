import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { categories, ownedShows } from "@/lib/catalog";
import { PodcastForm } from "@/components/studio/podcast-form";
import { artworkConfigured } from "@/lib/storage";

export default async function EditPodcast(props: PageProps<"/studio/podcasts/[id]/edit">) {
  const user = await requireUser("creator");
  const { id } = await props.params;
  const [show] = await ownedShows({ userId: user.id, id });
  if (!show) notFound();
  if (show.status === "archived") redirect(`/studio/podcasts/${id}`);
  return <><h1 className="page-title">Edit podcast</h1>
    <PodcastForm show={show} categories={await categories()} storage={artworkConfigured()}/></>;
}
