import { AccountShell } from "@/components/account/shell";
import { AccountLink, AuthForm } from "@/components/account/auth-form";

export const metadata = { title: "Log in · MonEcho" };

export default async function Page(props: PageProps<"/login">) {
  const query = await props.searchParams;
  return <AccountShell title="Log in" description="Welcome back to MonEcho.">
    {query.reset === "1" && <p role="status" className="mb-4">Password updated. Log in with your new password.</p>}
    
    <AuthForm mode="login" />
    <nav aria-label="Account links" className="mt-4 flex flex-wrap gap-x-5 border-t border-border pt-2">
      <AccountLink href="/forgot-password">Forgot password?</AccountLink>
      <AccountLink href="/register">Create account</AccountLink>
      <AccountLink href="/verify-email">Verify email</AccountLink>
    </nav>
  </AccountShell>;
}
