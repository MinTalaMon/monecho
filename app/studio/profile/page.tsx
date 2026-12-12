import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { ownCreator } from "@/lib/catalog";
import { CreatorForm } from "@/components/studio/creator-form";

export default async function CreatorProfile() {
  const user = await requireUser("creator");
  const creator = await ownCreator(user.id);
  if (!creator) redirect("/become-creator");
  return <><h1 className="page-title">Creator profile</h1><CreatorForm name={user.name} creator={creator}/></>;
}
