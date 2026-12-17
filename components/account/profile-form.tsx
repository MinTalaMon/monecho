"use client";

import { useState, type FormEvent } from "react";
import { saveProfile } from "@/app/profile/edit/actions";
import { Field, fieldClass } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import type { Profile } from "@/lib/validations/profile";
import { languages } from "@/lib/form-options";

export function ProfileForm({ profile }: { profile: Profile }) {
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string }>();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true); setFeedback(undefined);
    try { setFeedback(await saveProfile(data)); }
    catch { setFeedback({ ok: false, message: "Could not save your profile. Reload the page and try again." }); }
    finally { setPending(false); }
  }
  return <form method="post" className="space-y-4" onSubmit={submit} aria-busy={pending}>
    <Field name="displayName" label="Display name" defaultValue={profile.displayName} maxLength={80} required />
    <Field name="username" label="Username" defaultValue={profile.username} aria-describedby="username-hint" maxLength={32} />
    <p id="username-hint" className="text-sm text-muted-foreground">Optional. Use 3–32 letters (a–z), numbers or underscores.</p>
    <label className="block text-sm font-semibold">Biography
      <textarea className={fieldClass} rows={4} name="biography" maxLength={500} defaultValue={profile.biography} />
    </label>
    <Field name="avatarUrl" label="Avatar URL (HTTPS)" type="url" defaultValue={profile.avatarUrl} maxLength={2048} />
    <label className="block text-sm font-semibold">Preferred language
      <select className={fieldClass} name="preferredLanguage" defaultValue={profile.preferredLanguage}>
        {Object.entries(languages).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
      </select>
    </label>
    {feedback && <p role={feedback.ok ? "status" : "alert"} className={feedback.ok ? "text-sm" : "feedback-error"}>{feedback.message}</p>}
    <Button disabled={pending}>{pending ? "Saving…" : "Save profile"}</Button>
  </form>;
}
