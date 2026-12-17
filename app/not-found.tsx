import Link from "next/link";
export default function NotFound(){
  return <section className="empty">
    <h1 className="page-title">This page could not be found.</h1>
    <p>The link may have changed or the content may be unavailable.</p>
    <Link className="pill primary" href="/explore">Explore podcasts</Link>
  </section>;
}
