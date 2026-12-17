"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";

const subscribe = () => () => {};
const actions = {
  login: ["sign-in/email", "Log in"], register: ["sign-up/email", "Create account"],
  verify: ["send-verification-email", "Send verification link"], forgot: ["request-password-reset", "Send reset link"],
  reset: ["reset-password", "Save new password"], logout: ["sign-out", "Log out"],
} as const;

type Mode = keyof typeof actions;

export function AuthForm({ mode, token }: { mode: Mode; token?: string }) {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  const [pending, setPending] = useState(false);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [endpoint, label] = actions[mode];
  const hasPassword = mode === "register" || mode === "login" || mode === "reset";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setError(""); setMessage(""); setPending(true);
    const body: Record<string, unknown> = { ...values };
    if (mode === "register" || mode === "verify") body.callbackURL = "/verify-email?complete=1";
    if (mode === "forgot") body.redirectTo = "/reset-password";
    if (mode === "reset") { body.token = token; body.newPassword = body.password; delete body.password; }
    try {
      const response = await fetch(`/api/auth/${endpoint}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      if (!response.ok) {
        const reason = await response.json().catch(() => ({}));
        if (reason.code === "EMAIL_NOT_VERIFIED") setError("Verify your email before logging in.");
        else if (response.status === 429) setError("Too many requests. Wait a minute and try again.");
        else if (response.status >= 500) setError("This service is temporarily unavailable. Please try again later.");
        else if (mode === "login") setError("Check your email address and password.");
        else if (mode === "reset") setError("This reset link is invalid or expired. Request a new link.");
        else setError("Check your details and try again.");
        return;
      }
      if (mode === "login" || mode === "logout" || mode === "reset") {
        window.location.replace(mode === "login" ? "/profile" : mode === "reset" ? "/login?reset=1" : "/");
        return;
      }
      form.reset();
      setMessage(mode === "forgot" ? "If your account exists, check your inbox for a reset link."
        : "Check your inbox for a verification link if your account still needs verification.");
    } catch {
      setError("Could not reach MonEcho. Check your connection and try again.");
    } finally { setPending(false); }
  }

  return <form method="post" className="space-y-4" onSubmit={submit} aria-busy={pending}>
    {mode === "register" && <Field label="Display name" name="name" autoComplete="name" required maxLength={80} />}
    {mode !== "reset" && mode !== "logout" && <Field label="Email address" name="email" autoComplete="email" type="email" required maxLength={254} />}
    {hasPassword && <div>
      <Field label={mode === "reset" ? "New password" : "Password"} name="password" type={visible ? "text" : "password"}
        autoComplete={mode === "login" ? "current-password" : "new-password"} required
        minLength={mode === "login" ? 1 : 12} maxLength={128} aria-describedby={mode === "login" ? undefined : "password-hint"} />
      <div className="mt-1 flex items-center justify-between gap-2 text-sm">
        {mode !== "login" && <span id="password-hint" className="text-muted-foreground">12–128 characters</span>}
        <button type="button" className="min-h-11 underline" aria-pressed={visible} onClick={() => setVisible(!visible)}>
          {visible ? "Hide password" : "Show password"}
        </button>
      </div>
    </div>}
    {error && <p role="alert" className="feedback-error">{error}</p>}
    {message && <p role="status" className="rounded-lg bg-muted p-3 text-sm">{message}</p>}
    <Button disabled={!hydrated || pending} className="w-full">{pending ? "Please wait…" : label}</Button>
  </form>;
}

export function AccountLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4" href={href}>{children}</Link>;
}
