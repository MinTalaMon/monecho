"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { updateCreator } from "@/app/studio/actions";
import { Field, fieldClass } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import type { Creator } from "@/lib/catalog";

export function CreatorForm({ creator, name }: { creator?: Creator; name: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    try {
      const error = await updateCreator(new FormData(event.currentTarget), !creator);
      if (error) setMessage(error);
      else router.push("/studio?profile=saved");
    } catch { setMessage("Couldn’t connect. Please try again."); }
    finally { setPending(false); }
  }
  return <form method="post" onSubmit={submit} className="studio-form" aria-busy={pending}>
    <Field label="Creator display name" name="displayName" defaultValue={creator?.name ?? name} required maxLength={80}/>
    <Field label="Creator username" name="slug" defaultValue={creator?.slug} minLength={3} maxLength={32} required
      aria-describedby="creator-hint"/>
    <small id="creator-hint">Your public address uses this username. Use letters a–z, numbers, hyphens or underscores.</small>
    <label>Biography<textarea name="biography" rows={4} defaultValue={creator?.biography} maxLength={500} className={fieldClass}/></label>
    <Field label="Creator image URL (HTTPS)" name="avatarUrl" defaultValue={creator?.avatar ?? ""} type="url" maxLength={2048}/>
    <p className="muted">Your creator details become public when you publish a podcast.</p>
    {message && <p role="alert" className="feedback-error">{message}</p>}
    <Button disabled={pending}>{pending ? "Saving…" : creator ? "Save creator profile" : "Become a creator"}</Button>
  </form>;
}
