import type { ReactNode } from "react";

export function AccountShell({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <div className="mx-auto max-w-lg py-6 sm:py-12">
    <section className="rounded-2xl border border-border bg-card p-6 sm:p-9">
      <h1 className="text-3xl font-semibold leading-tight tracking-tight">{title}</h1>
      {description && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>}
      <div className="mt-6">{children}</div>
    </section>
  </div>;
}
