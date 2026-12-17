"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Status, Action } from "@/lib/validations/podcast";

export async function episodePost(id: string, data: FormData | Record<string,string>) {
  const form = data instanceof FormData ? data : new FormData();
  if (!(data instanceof FormData)) for (const [key,value] of Object.entries(data)) form.set(key,value);
  const response = await fetch("/api/episodes" + (id ? "/" + id : ""), { method: "POST", body: form });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? "Couldn’t save the episode.");
  return body;
}

export function EpisodeActions({ id, status }: { id: string; status: Status }) {
  const [busy, setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const router = useRouter();
  const action = status === "draft" ? "publish" : status === "published" ? "unpublish" : "restore";
  async function change(action: Action) {
    const label = action === "restore" ? "Restore this episode as a draft?" :
      action[0].toUpperCase() + action.slice(1) + " this episode?";
    if (!window.confirm(label)) return;
    setMessage("");
    setBusy(true);
    try {
      await episodePost(id,{action});
      router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Try again."); }
    finally { setBusy(false); }
  }
  return <>
    <button className="pill primary" disabled={busy} onClick={() => change(action)}>{busy ? "Saving…" : action[0].toUpperCase() + action.slice(1)}</button>
    {status !== "archived" && <button className="pill outline-button destructive" disabled={busy} onClick={() => change("archive")}>Archive</button>}
    {message && <p className="feedback-error" role="alert">{message}</p>}
  </>;
}
