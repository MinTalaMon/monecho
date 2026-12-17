"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Field, fieldClass } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import type { Category, Podcast } from "@/lib/catalog";
import { artworkTypes, maxArtwork } from "@/lib/form-options";

export function PodcastForm({ show, categories, storage }: { show?: Podcast; categories: Category[]; storage: boolean }) {
  const router = useRouter();
  const [preview, setPreview] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function select(input: HTMLInputElement) {
    const file = input.files?.[0];
    setError("");
    setPreview("");
    if (!file) return;
    if (!artworkTypes.includes(file.type) || !file.size || file.size > maxArtwork) {
      input.value = "";
      setError("Choose a JPEG, PNG or WebP up to 5 MB.");
      return;
    }
    setPreview(URL.createObjectURL(file));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const upload = new XMLHttpRequest();
    upload.open(show ? "PATCH" : "POST", show ? `/api/podcasts/${show.id}` : "/api/podcasts");
    upload.responseType = "json";
    upload.timeout = 60000;
    setError("");
    setProgress(0);
    upload.upload.onprogress = e => {
      if (e.lengthComputable) setProgress(Math.round(e.loaded * 100 / e.total));
    };
    upload.onloadend = () => {
      if (upload.status >= 200 && upload.status < 300 && upload.response?.id) {
        router.push(`/studio/podcasts/${upload.response.id}?saved=1`);
        router.refresh();
      } else {
        setProgress(null);
        setError(upload.response?.error ?? "Couldn’t confirm the save. Check My Podcasts before retrying.");
      }
    };
    upload.send(form);
  }
  const image = preview || show?.art;
  return <form method="post" onSubmit={submit} className="studio-form" aria-busy={progress !== null}>
    <Field label="Podcast title" name="title" required maxLength={150} defaultValue={show?.title}/>
    <label>Description<textarea className={fieldClass} rows={5} name="description" maxLength={4000} defaultValue={show?.description}/></label>
    <label>Content language<select name="language" className={fieldClass}><option value="mnw">Mon</option></select></label>
    <fieldset><legend>Categories</legend><div className="category-options">
      {categories.map(item => <label key={item.id}>
        <input type="checkbox" name="categories" value={item.id} defaultChecked={show?.categories.some(cat => cat.id === item.id)}/>{item.name}
      </label>)}
    </div></fieldset>
    {image && <Image unoptimized src={image} alt="Cover preview" width={160} height={160} className="rounded-xl"/>}
    <Field label={show?.art ? "Replace cover artwork" : "Cover artwork"} type="file" accept={artworkTypes.join(",")} name="artwork"
      onChange={e => select(e.currentTarget)} disabled={!storage} aria-describedby="cover-hint"/>
    <small id="cover-hint">{storage ? "Square JPEG, PNG or WebP, 300–4096 px, up to 5 MB. Recommended size 1400 × 1400."
      : "Cover storage is unavailable. You can save podcast details and add artwork later."}</small>
    {show?.status === "published" && <p className="muted">Saving updates the published podcast immediately.</p>}
    {progress !== null && <div role="status"><progress aria-label="Upload progress" max={100} value={progress}/> {progress === 100 ? "Saving…" : `${progress}%`}</div>}
    {error && <p role="alert" className="feedback-error">{error}</p>}
    <Button disabled={progress !== null}>{show ? "Save changes" : "Save draft"}</Button>
  </form>;
}
