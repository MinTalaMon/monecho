import {headers} from "next/headers";
import {siteOrigin} from "@/lib/site";

type Props={path:string;title:string;description:string;art:string|null;creator:string;username:string;
  episode?:{show:string;slug:string;date:Date|null;seconds:number|null}};
export async function StructuredData({path,title,description,art,creator,username,episode}:Props){
  const origin=siteOrigin();
  const data={"@context":"https://schema.org","@type":episode?"PodcastEpisode":"PodcastSeries",
    url:origin+path,name:title,description,inLanguage:"mnw",image:art?origin+art:undefined,
    author:{"@type":"Person",name:creator,url:origin+"/creators/"+username},
    ...(episode?{datePublished:episode.date?.toISOString(),timeRequired:episode.seconds?"PT"+episode.seconds+"S":undefined,
      partOfSeries:{"@type":"PodcastSeries",name:episode.show,url:origin+"/podcasts/"+episode.slug}}:{})};
  const nonce=(await headers()).get("x-nonce")??undefined;
  return <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{__html:JSON.stringify(data).replaceAll("<","\\u003c")}}/>;
}
