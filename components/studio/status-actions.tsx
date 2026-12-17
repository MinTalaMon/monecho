"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { setPublication } from "@/app/studio/actions";
import type { Status, Action } from "@/lib/validations/podcast";

export function StatusActions({ id, status }: { id: string; status: Status }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  async function apply(action: Action) {
    if (action === "archive" && !window.confirm("Archive this podcast? It will be hidden from listeners. You can restore it as a draft.")) return;
    if (action === "unpublish" && !window.confirm("Unpublish this podcast and return it to drafts?")) return;
    setPending(true);
    setError("");
    try {
      const failure = await setPublication(id, action);
      if (failure) setError(failure);
      else router.refresh();
    } catch { setError("Couldn’t confirm the change. Refresh and try again."); }
    finally { setPending(false); }
  }
  const main = status === "archived" ? "restore" : status === "draft" ? "publish" : "unpublish";
  return <>
    <button className="pill primary" disabled={pending} onClick={() => apply(main)}>{pending ? "Saving…" : main[0].toUpperCase() + main.slice(1)}</button>
    {status !== "archived" && <button className="pill outline-button destructive" disabled={pending} onClick={() => apply("archive")}>Archive</button>}
    {error && <p className="feedback-error" role="alert">{error}</p>}
  </>;
}
