import {getPool} from "@/lib/db";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { ownCreator } from "@/lib/catalog";
import { CreatorForm } from "@/components/studio/creator-form";

export default async function BecomeCreator() {
  const user = await requireUser();
  if (await ownCreator(user.id)) redirect("/studio/profile");
  if(!(await getPool().query("SELECT creator_onboarding FROM platform_settings")).rows[0]?.creator_onboarding)
    return <p className="empty">New creator applications are temporarily closed.</p>;
  return <><h1 className="page-title">Become a creator</h1><CreatorForm name={user.name}/></>;
}
