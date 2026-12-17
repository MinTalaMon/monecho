import {cookies} from "next/headers";
import {requireUser} from "@/lib/session";
import {AdminShell} from "@/components/admin/shell";
import "./admin.css";
export const metadata={title:"Administration · MonEcho",robots:{index:false,follow:false},referrer:"no-referrer" as const};
export default async function Layout({children}:{children:React.ReactNode}){
  const {name,role,image}=await requireUser("admin");
  const theme=(await cookies()).get("monecho-theme")?.value;
  return <AdminShell viewer={{name,role,image}} theme={theme==="dark"||theme==="light"?theme:"system"}>{children}</AdminShell>;
}
