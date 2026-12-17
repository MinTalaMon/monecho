"use client";

import { TrackButton } from "@/components/player/buttons";
import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, Radio } from "lucide-react";
import type { Podcast } from "@/lib/catalog";

export function FeaturedPodcast({ shows }: { shows: Podcast[] }) {
  const [index, setIndex] = useState(0);
  const show = shows[index] ?? shows[0];
  return <section aria-label="Featured podcasts" className="hero featured">
    {show.art && <div className="featured-art"><Image src={show.art} fill preload unoptimized alt={show.title + " cover"}/></div>}
    <div className="hero-copy" aria-live="polite">
      <div className="eyebrow"><Radio size={18}/>Featured podcast</div>
      <h2 lang="mnw" className="line-clamp-2">{show.title}</h2>
      <p lang="mnw" className="line-clamp-2">{show.description}</p>
      <div className="flex flex-wrap gap-2">{show.latest && <TrackButton track={show.latest} variant="latest"/>}
      <Link className={show.latest ? "pill hero-link" : "pill primary"} href={`/podcasts/${show.slug}`}>View podcast <ArrowRight size={17}/></Link></div>
    </div>
    {shows.length > 1 && <div className="hero-controls">
      <div className="dots" aria-hidden="true">{shows.map((item, i) => <i key={item.slug} className={i === index ? "selected" : ""}/>)}</div>
      <button aria-label="Previous featured podcast" onClick={() => setIndex((index + shows.length - 1) % shows.length)}><ChevronLeft/></button>
      <button aria-label="Next featured podcast" onClick={() => setIndex((index + 1) % shows.length)}><ChevronRight/></button>
    </div>}
  </section>;
}
