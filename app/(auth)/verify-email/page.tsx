import { AccountShell } from "@/components/account/shell";
import { AccountLink, AuthForm } from "@/components/account/auth-form";

export const metadata = { title: "Verify your email · MonEcho" };

export default async function Page(props: PageProps<"/verify-email">) {
  const query = await props.searchParams;
  return <AccountShell title="Verify your email" description="Use the link in your inbox. You can request a fresh link here.">
    
    {query.error ? <p role="alert" className="feedback-error mb-4">This link is invalid or expired. Request another below.</p> : query.complete === "1" && <p role="status" className="mb-4">Email verified. You can now log in.</p>}
    <AuthForm mode="verify" />
    <nav aria-label="Account links" className="mt-4 flex flex-wrap gap-x-5 border-t border-border pt-2">
      <AccountLink href="/login">Log in</AccountLink>
    </nav>
  </AccountShell>;
}
