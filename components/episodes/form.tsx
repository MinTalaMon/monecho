"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Field, fieldClass } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import type { Episode } from "@/lib/episodes";
import { artworkTypes, maxArtwork } from "@/lib/form-options";
import { episodePost } from "./actions";

// Keep server-rendered form fields inert until React can handle edits and uploads.
const subscribe=()=>()=>{};
export function EpisodeForm({ podcast, title, art, storage, limit, initial }: {
  podcast: string; title: string; art: string | null; storage: boolean; limit: number; initial?: Episode;
}) {
  const router = useRouter();
  const interactive=useSyncExternalStore(subscribe,()=>true,()=>false);
  const id = useRef(initial?.id ?? "");
  const dirty = useRef(false);
  const request = useRef<XMLHttpRequest | null>(null);
  const [preview,setPreview] = useState("");
  const [file,setFile] = useState<File>();
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [progress,setProgress] = useState<number | null>(null);
  const published = initial?.status === "published";
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); },[preview]);
  useEffect(() => {
    function leave(e: BeforeUnloadEvent) {
      if (dirty.current) { e.preventDefault(); e.returnValue = true; }
    }
    function navigate(e: MouseEvent) {
      if (dirty.current && e.target instanceof Element && e.target.closest("a[href]") && !e.ctrlKey && !e.metaKey &&
        !window.confirm("Leave this form? Unsaved changes and incomplete uploads will be lost.")) {
        e.preventDefault();
        e.stopPropagation();
      }
    }
    window.addEventListener("beforeunload",leave);
    document.addEventListener("click",navigate,true);
    return () => {
      window.removeEventListener("beforeunload",leave);
      document.removeEventListener("click",navigate,true);
      request.current?.abort();
    };
  },[]);

  async function upload(file: File) {
    const ticket = await episodePost(id.current,{ action:"upload",size:String(file.size),name:file.name,type:"audio/mpeg" });
    setProgress(0);
    setMessage("Uploading MP3…");
    try {
      await new Promise<void>((resolve,reject) => {
        const xhr = new XMLHttpRequest();
        request.current = xhr;
        xhr.open("PUT",ticket.url);
        xhr.setRequestHeader("Content-Type","audio/mpeg");
        xhr.setRequestHeader("If-None-Match","*");
        xhr.timeout = 600000;
        xhr.upload.onprogress = e => { if (e.lengthComputable) setProgress(Math.round(100 * e.loaded / e.total)); };
        xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error("Storage rejected the upload. Try again."));
        xhr.onerror = xhr.ontimeout = () => reject(new Error("Transfer interrupted. Check your connection and try again."));
        xhr.onabort = () => reject(new Error("Upload cancelled. Your draft is saved."));
        xhr.send(file);
      });
    } catch (failure) {
      await episodePost(id.current,{action:"cancel",upload:ticket.upload}).catch(() => {});
      throw failure;
    } finally { request.current = null; setProgress(null); }
    setMessage("Uploaded. Checking audio with FFprobe…");
    const result = await episodePost(id.current,{action:"complete",upload:ticket.upload});
    if (!result.ready) throw new Error("Validation is in progress. Check the episode preview shortly.");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const publish = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "publish";
    if (publish && !window.confirm("Publish this episode after validation?")) return;
    if (published && !window.confirm("Save these changes to the published episode?")) return;
    if (file && initial?.audio === "ready" && !window.confirm("Replace the current audio once this file passes validation?")) return;
    const element = event.currentTarget;
    const data = new FormData(element);
    data.set("podcast",podcast);
    setBusy(true);
    setError("");
    setMessage("Saving episode details…");
    dirty.current = true;
    try {
      const saved = await episodePost(id.current,data);
      id.current = saved.id;
      if (file) {
        setMessage("Draft saved. Preparing upload…");
        await upload(file);
        setFile(undefined);
        const input = element.querySelector<HTMLInputElement>("#audio-file");
        if (input) input.value = "";
      }
      if (publish) {
        setMessage("Publishing…");
        await episodePost(id.current,{action:"publish"});
      }
      dirty.current = false;
      router.push("/studio/episodes/" + id.current + "?saved=1");
      router.refresh();
    } catch (failure) {
      setMessage(id.current ? "Check your saved episode in Studio." : "");
      setError(failure instanceof Error ? failure.message : "Couldn’t confirm this save. Check Studio before retrying.");
      setBusy(false);
    }
  }
  const image = preview || initial?.art || art;
  return <>
    <h1 className="page-title">{initial ? "Edit episode" : "Create episode"}</h1>
    <form method="post" className="studio-form" aria-busy={!interactive || busy} onChange={() => { dirty.current = true; }} onSubmit={save}>
      <p className="muted">{title} · {initial ? "Audio " + initial.audio : "New draft"}</p>
      <fieldset className="grid gap-5" disabled={!interactive || busy}>
        <Field label="Episode title" name="title" defaultValue={initial?.title} required maxLength={150}/>
        <label>Episode description<textarea name="description" className={fieldClass} rows={5} defaultValue={initial?.description} maxLength={8000}/></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field type="number" name="episode" label="Episode number" min={1} max={99999999} defaultValue={initial?.number ?? ""}/>
          <Field type="number" name="season" label="Season number" min={1} max={99999999} defaultValue={initial?.season ?? ""}/>
        </div>
        {published ? <p>Unpublish this episode to replace audio.</p> : <>
          <Field id="audio-file" type="file" label="Audio file" accept=".mp3,audio/mpeg" disabled={!storage || !limit}
            aria-describedby="mp3-hint" onChange={e => {
              const selected = e.target.files?.[0];
              setError("");
              if (selected && (!/\.mp3$/i.test(selected.name) || !selected.size || selected.size > limit * 1024 * 1024)) {
                setError("Choose a nonempty MP3 up to " + limit + " MB.");
                e.target.value = "";
                setFile(undefined);
              } else setFile(selected);
            }}/>
          <small id="mp3-hint">MP3 · Up to {limit} MB · 64 kbps recommended for speech. Use a separate cover image.</small>
          {file && <p>{file.name} · {file.size.toLocaleString()} bytes</p>}
        </>}
        {image && <Image src={image} alt="Episode artwork preview" width={140} height={140} unoptimized className="rounded-xl"/>}
        <Field label="Episode artwork (optional)" name="artwork" type="file" accept={artworkTypes.join(",")} disabled={!storage}
          aria-describedby="art-hint" onChange={e => {
            const cover = e.target.files?.[0];
            setError("");
            setPreview("");
            if (!cover) return;
            if (!artworkTypes.includes(cover.type) || cover.size > maxArtwork) {
              e.target.value = "";
              setError("Choose a JPEG, PNG or WebP up to 5 MB.");
            } else setPreview(URL.createObjectURL(cover));
          }}/>
        <small id="art-hint">Square JPEG, PNG or WebP · 300–4096 px · Up to 5 MB. Defaults to the podcast cover.</small>
        {!storage && <p role="status">Storage is unavailable. You can save episode details and upload media later.</p>}
      </fieldset>
      {progress !== null && <div className="actions"><progress aria-label="Audio upload" value={progress} max={100}/>{progress}%
        <button type="button" className="pill outline-button" onClick={() => request.current?.abort()}>Cancel upload</button></div>}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert" className="feedback-error">{error}</p>}
      <div className="actions">
        <Button value="save" disabled={!interactive || busy}>{published ? "Save changes" : "Save draft"}</Button>
        {!published && <button value="publish" className="pill outline-button" disabled={!interactive || busy}>Publish</button>}
      </div>
    </form>
  </>;
}
