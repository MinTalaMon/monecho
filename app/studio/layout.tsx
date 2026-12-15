import Link from "next/link";
import { requireUser } from "@/lib/session";

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  await requireUser("creator");
  return <><nav aria-label="Studio" className="filters">
    <Link href="/studio">Dashboard</Link><Link href="/studio/analytics">Analytics</Link><Link href="/studio/podcasts">My podcasts</Link>
    <Link href="/studio/episodes">Episodes</Link>
    <Link href="/studio/comments">Comments</Link>
    <Link href="/studio/podcasts/create">Create podcast</Link><Link href="/studio/profile">Creator profile</Link>
  </nav>{children}</>;
}
