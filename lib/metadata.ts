import type {Metadata} from "next";
import {cache} from "react";
import {publicCreators,publishedShows} from "./catalog";
import {publishedEpisodes} from "./episodes";
import {siteOrigin} from "./site";

export const publicShow=cache(async (slug:string)=>(await publishedShows({slug,limit:1}))[0]);
export const publicTrack=cache(async (id:string)=>(await publishedEpisodes({id,limit:1}))[0]);
export const publicCreator=cache(async (username:string)=>(await publicCreators({username,limit:1}))[0]);

export function publicMetadata(path:string,title:string,summary:string,art?:string|null):Metadata{
  const origin=siteOrigin();
  const url=origin+path;
  const description=Array.from(summary.trim().replace(/\s+/g," ")).slice(0,180).join("");
  const image=origin+(art??"/art/river.webp");
  return {title,description,alternates:{canonical:url},
    openGraph:{url,title,description,siteName:"MonEcho",type:"website",images:[{url:image,alt:title}]},
    twitter:{card:art?"summary":"summary_large_image",title,description,images:[image]}};
}
