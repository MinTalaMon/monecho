import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { publishedShows } from "@/lib/catalog";
import { ShareButton } from "@/components/catalog/share";
import { SectionHeader } from "@/components/catalog/cards";

export default async function PodcastPage(props: PageProps<"/podcasts/[slug]">) {
  const { slug } = await props.params;
  const [show] = await publishedShows({ slug });
  if (!show?.art) notFound();
  return <>
    <section className="details">
      <Image src={show.art} alt={show.title + " cover"} width={300} height={300} unoptimized priority/>
      <div>
        <div className="flex flex-wrap gap-3">{show.categories.map(item =>
          <Link key={item.id} href={`/categories/${item.slug}`}>{item.name}</Link>)}</div>
        <h1 lang="mnw">{show.title}</h1>
        <Link href={`/creators/${show.username}`}>{show.creator}</Link> · Mon
        <p lang="mnw" className="whitespace-pre-wrap">{show.description}</p>
        <div className="actions"><ShareButton/></div>
      </div>
    </section>
    <SectionHeader title="Episodes"/><p className="muted">No episodes have been published yet.</p>
  </>;
}
