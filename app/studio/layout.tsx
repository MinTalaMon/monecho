import Link from "next/link";
import { requireUser } from "@/lib/session";

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const user=await requireUser("creator");
  return <><nav aria-label="Studio" className="filters">
    <Link href="/studio">Dashboard</Link><Link href="/studio/analytics">Analytics</Link><Link href="/studio/podcasts">My podcasts</Link>
    <Link href="/studio/episodes">Episodes</Link>
    <Link href="/studio/comments">Comments</Link>
    <Link href="/studio/podcasts/create">Create podcast</Link><Link href="/studio/profile">Creator profile</Link>
  </nav>{user.publishing==="restricted" && <p role="status" className="my-4">Publishing is restricted. You can work on drafts and unpublish existing content.</p>}{children}</>;
}
