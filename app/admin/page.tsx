import {requireUser} from "@/lib/session";
import {Overview} from "@/components/admin/overview";

export default async function Page(){
  await requireUser("admin");
  return <><h1>Administration</h1><Overview home params={{}}/></>;
}
