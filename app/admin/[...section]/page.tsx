import {notFound} from "next/navigation";
import {requireUser} from "@/lib/session";
import {getPool} from "@/lib/db";
import {isSection} from "@/lib/admin/records";
import {Decision} from "@/components/admin/decision";
import {Detail,Directory} from "@/components/admin/records";
import {Overview} from "@/components/admin/overview";

export default async function Page(props:PageProps<"/admin/[...section]">){
  const user=await requireUser("admin");
  const {section}=await props.params;
  const [area,id,edit]=section;
  const params=await props.searchParams;
  if(area==="analytics" && !id)return <><h1>Platform analytics</h1><Overview params={params}/></>;
  if(area==="settings" && !id){
    const state=(await getPool().query("SELECT creator_onboarding,xmin::text version FROM platform_settings")).rows[0];
    const open=state.creator_onboarding;
    return <><h1>System Settings</h1><section className="admin-panel"><h2>Creator onboarding</h2>
      <p>Applications are {open?"open":"closed"}. Existing creator accounts keep their privileges.</p>
      <Decision action={open?"closeOnboarding":"openOnboarding"} id="onboarding" version={state.version}
        label={open?"Close onboarding":"Open onboarding"} subject="Creator applications"/></section></>;
  }
  if(!isSection(area))notFound();
  if(!id)return <Directory area={area} params={params}/>;
  if(!/^[a-zA-Z0-9_-]{1,128}$/.test(id)||section.length>3||["audit-logs","moderation","featured"].includes(area)
    ||(area==="categories" && id!=="create"?edit!=="edit":!!edit))notFound();
  return <Detail area={area} id={id} actor={user.id} params={params}/>;
}
