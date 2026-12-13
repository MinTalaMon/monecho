import { notFound } from "next/navigation";
import { ownedEpisodes } from "@/lib/episodes";
import { requireUser } from "@/lib/session";
import { StudioEpisodes } from "@/components/episodes/list";

export default async function Preview(props: PageProps<"/studio/episodes/[id]">) {
  const user = await requireUser("creator");
  const items = await ownedEpisodes(user.id,{ id:(await props.params).id });
  if (!items.length) notFound();
  return <><h1 className="page-title">Episode preview</h1>
    {(await props.searchParams).saved && <p role="status">Episode saved.</p>}
    <StudioEpisodes items={items} detail/></>;
}
