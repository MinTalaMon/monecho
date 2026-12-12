import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-svh max-w-6xl flex-col justify-center gap-12 px-6 py-14 sm:px-12 lg:flex-row lg:items-center lg:justify-between lg:gap-16">
      <div className="max-w-xl">
        <p className="mb-10 flex items-center gap-3 text-2xl font-bold tracking-tight">
          <span aria-hidden="true" className="brand-mark"><i /><i /><i /><i /><i /></span>
          MonEcho
        </p>
        <h1 className="text-6xl leading-[0.99] font-semibold tracking-[-0.065em] sm:text-8xl">
          The Voice of Mon People
        </h1>
        <p className="mt-7 max-w-md text-lg leading-relaxed text-muted-foreground">
          A home for Mon-language podcasts, stories and conversations from Mon communities worldwide.
        </p>
        <nav aria-label="Account" className="mt-7 flex items-center gap-5">
          <Link href="/profile" className={buttonClass}>My account</Link>
          <Link href="/register" className="inline-flex min-h-11 items-center underline underline-offset-4">Create account</Link>
        </nav>
      </div>
      <div aria-hidden="true" className="echo-art">
        <div className="echo-rings" />
        <div className="echo-rings echo-return" />
      </div>
    </main>
  );
}
