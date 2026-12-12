import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { categories, ownCreator } from "@/lib/catalog";
import { PodcastForm } from "@/components/studio/podcast-form";
import { artworkConfigured } from "@/lib/storage";

export default async function CreatePodcast() {
  const user = await requireUser("creator");
  if (!await ownCreator(user.id)) redirect("/become-creator");
  return <><h1 className="page-title">Create podcast</h1>
    <PodcastForm categories={await categories()} storage={artworkConfigured()}/></>;
}
