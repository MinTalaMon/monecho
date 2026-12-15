import {requireUser} from "@/lib/session";
import {pageNumber} from "@/lib/catalog";
import {NotificationList} from "@/components/community/notifications";

export default async function Notifications(props:PageProps<"/notifications">) {
  await requireUser();
  const page=Math.min(10000,pageNumber((await props.searchParams).page));
  return <><h1 className="page-title">Notifications</h1><NotificationList key={page} page={page}/></>;
}
