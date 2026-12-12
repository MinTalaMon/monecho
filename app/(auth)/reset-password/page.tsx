import { AccountShell } from "@/components/account/shell";
import { AccountLink, AuthForm } from "@/components/account/auth-form";

export const metadata = { title: "Reset your password · MonEcho", referrer: "no-referrer" } as const;

export default async function Page(props: PageProps<"/reset-password">) {
  const query = await props.searchParams;
  return <AccountShell title="Reset your password" description="Choose a password for your MonEcho account.">
    
    
    {typeof query.token === "string" && query.token && !query.error ? <AuthForm mode="reset" token={query.token} /> : <p role="alert">Open a valid reset link from your email, or request another below.</p>}
    <nav aria-label="Account links" className="mt-4 flex flex-wrap gap-x-5 border-t border-border pt-2">
      <AccountLink href="/forgot-password">Request a new link</AccountLink>
      <AccountLink href="/login">Log in</AccountLink>
    </nav>
  </AccountShell>;
}
