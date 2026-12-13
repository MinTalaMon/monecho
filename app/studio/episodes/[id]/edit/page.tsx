import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { ownedEpisodes } from "@/lib/episodes";
import { EpisodeForm } from "@/components/episodes/form";
import { artworkConfigured } from "@/lib/storage";
import { maxAudioMB, maxAudioBytes } from "@/lib/audio-probe";

export default async function Edit(props: PageProps<"/studio/episodes/[id]/edit">) {
  const owner = await requireUser("creator");
  const [item] = await ownedEpisodes(owner.id,{ id:(await props.params).id });
  if (!item || item.status === "archived" || item.parent === "archived") notFound();
  return <EpisodeForm podcast={item.podcastId} title={item.podcast} art={item.art} initial={item}
    storage={artworkConfigured()} limit={maxAudioBytes ? maxAudioMB : 0}/>;
}
