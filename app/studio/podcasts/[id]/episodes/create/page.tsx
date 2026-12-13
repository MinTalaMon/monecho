import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { ownedShows } from "@/lib/catalog";
import { EpisodeForm } from "@/components/episodes/form";
import { artworkConfigured } from "@/lib/storage";
import { maxAudioMB, maxAudioBytes } from "@/lib/audio-probe";

export default async function Create(props: PageProps<"/studio/podcasts/[id]/episodes/create">) {
  const owner = await requireUser("creator");
  const [show] = await ownedShows({ userId: owner.id, id: (await props.params).id });
  if (!show || show.status === "archived") notFound();
  return <EpisodeForm podcast={show.id} title={show.title} art={show.art} storage={artworkConfigured()} limit={maxAudioBytes ? maxAudioMB : 0}/>;
}
