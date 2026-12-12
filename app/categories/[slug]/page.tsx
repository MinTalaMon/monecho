import { notFound } from "next/navigation";
import { categories, pageNumber, publishedShows } from "@/lib/catalog";
import { PodcastGrid, EmptyState, Pagination } from "@/components/catalog/cards";

export default async function Category(props: PageProps<"/categories/[slug]">) {
  const [{ slug }, query, topics] = await Promise.all([props.params, props.searchParams, categories()]);
  const category = topics.find(item => item.slug === slug);
  if (!category) notFound();
  const page = pageNumber(query.page);
  const shows = await publishedShows({ category: slug, page });
  return <><h1 className="page-title">{category.name}</h1>
    {shows.length ? <PodcastGrid shows={shows.slice(0, 10)}/> : <EmptyState>No published podcasts in this category yet.</EmptyState>}
    <Pagination page={page} more={shows.length > 10} query={query}/></>;
}
