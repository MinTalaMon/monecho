"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {useEffect,useState,type ReactNode} from "react";
import {ArrowLeft,LayoutDashboard,Users,Mic,Podcast,AudioLines,Tags,MessagesSquare,Flag,ShieldCheck,Star,ChartColumn,ScrollText,Settings,Menu} from "lucide-react";
import {Brand,ThemeSwitcher,UserMenu,type Theme} from "../layout/navigation";

const links=[
  ["","Dashboard",LayoutDashboard],["users","Users",Users],["creators","Creators",Mic],
  ["podcasts","Podcasts",Podcast],["episodes","Episodes",AudioLines],["categories","Categories",Tags],
  ["comments","Comments",MessagesSquare],["reports","Reports",Flag],["moderation","Moderation",ShieldCheck],
  ["featured","Featured Content",Star],["analytics","Analytics",ChartColumn],["audit-logs","Audit Logs",ScrollText],["settings","System Settings",Settings]
] as const;
export function AdminShell({children,theme,viewer}:{children:ReactNode;theme:Theme;viewer:{name:string;role:string;image?:string|null}}){
  const [open,setOpen]=useState(false);
  const [saved,setSaved]=useState(false);
  useEffect(()=>{
    let timer:ReturnType<typeof setTimeout>;
    const notify=()=>{
      clearTimeout(timer);
      setSaved(true);
      timer=setTimeout(()=>setSaved(false),3500);
    };
    document.addEventListener("admin-saved",notify);
    return ()=>{document.removeEventListener("admin-saved",notify);clearTimeout(timer);};
  },[]);
  const [,,area="",detail]=usePathname().split("/");
  const title=links.find(([key])=>key===area)?.[1]??"Administration";
  return <div className="admin-frame">
    <header className="admin-top">
      <button className="admin-toggle" aria-label="Administration menu" aria-controls="admin-links" aria-expanded={open} onClick={()=>setOpen(!open)}><Menu/></button>
      <nav aria-label="Breadcrumb"><Link href="/admin">Admin</Link> / <Link href={area?"/admin/"+area:"/admin"}>{title}</Link>{detail && (detail==="create"?" / Create":" / Details")}</nav>
      <div className="tools"><ThemeSwitcher initial={theme}/><UserMenu viewer={viewer}/></div>
    </header>
    <aside data-open={open} id="admin-links">
      <Brand/>
      <nav aria-label="Administration">{links.map(([key,name,Icon])=><Link key={key} href={key?"/admin/"+key:"/admin"} prefetch={false}
        aria-current={key===area?"page":undefined} onClick={()=>setOpen(false)}><Icon size={19}/>{name}</Link>)}
        <Link href="/"><ArrowLeft size={19}/>Return to MonEcho</Link>
      </nav>
    </aside>
    {saved && <div role="status" className="admin-toast">Changes saved</div>}
    <main id="content" tabIndex={-1}>{children}</main>
  </div>;
}
