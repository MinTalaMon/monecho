import type { ReactNode } from "react";

export function AccountShell({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <div className="account-shell">
    <section className="account-panel">
      <div className="account-emblem" aria-hidden="true"><span className="brand-mark"><i/><i/><i/><i/><i/></span></div>
      <h1>{title}</h1>
      {description && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>}
      <div className="mt-6">{children}</div>
    </section>
  </div>;
}
