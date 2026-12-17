import type {MetadataRoute} from "next";
import {getPool} from "@/lib/db";
import {publicPodcast,publicEpisode,episodeSources} from "@/lib/episodes";
import {siteOrigin} from "@/lib/site";

export const dynamic="force-dynamic";
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
  const origin=siteOrigin();
  const {rows}=await getPool().query<{path:string}>(`
    SELECT '/categories/'||slug path FROM categories WHERE is_active
    UNION ALL SELECT '/creators/'||c.slug FROM creators c WHERE EXISTS
      (SELECT 1 FROM podcasts p WHERE p.creator_id=c.id AND ${publicPodcast})
    UNION ALL SELECT '/podcasts/'||p.slug FROM podcasts p WHERE ${publicPodcast}
    UNION ALL SELECT '/episodes/'||e.id FROM ${episodeSources} WHERE ${publicEpisode}
    ORDER BY path LIMIT 49990`);
  return ["/","/explore","/categories",...rows.map(r=>r.path)].map(path=>({url:origin+path}));
}
