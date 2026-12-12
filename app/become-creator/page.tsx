import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { ownCreator } from "@/lib/catalog";
import { CreatorForm } from "@/components/studio/creator-form";

export default async function BecomeCreator() {
  const user = await requireUser();
  if (await ownCreator(user.id)) redirect("/studio/profile");
  return <><h1 className="page-title">Become a creator</h1><CreatorForm name={user.name}/></>;
}
