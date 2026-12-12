import Link from "next/link";
import type { ReactNode } from "react";

export function AccountShell({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <main className="mx-auto flex min-h-svh max-w-lg flex-col justify-center px-5 py-12">
    <Link href="/" className="mb-8 flex w-fit items-center gap-2.5 text-xl font-bold tracking-tight">
      <span aria-hidden="true" className="brand-mark"><i /><i /><i /><i /><i /></span>MonEcho
    </Link>
    <section className="rounded-2xl border border-border bg-card p-6 sm:p-9">
      <h1 className="text-3xl font-semibold leading-tight tracking-tight">{title}</h1>
      {description && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>}
      <div className="mt-6">{children}</div>
    </section>
  </main>;
}
