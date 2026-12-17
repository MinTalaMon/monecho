import { AccountShell } from "@/components/account/shell";
import { AccountLink, AuthForm } from "@/components/account/auth-form";

export const metadata = { title: "Create an account · MonEcho" };

export default function Page() {
  
  return <AccountShell title="Create an account" description="Choose a display name and verify your email to join MonEcho.">
    
    
    <AuthForm mode="register" />
    <nav aria-label="Account links" className="mt-4 flex flex-wrap gap-x-5 border-t border-border pt-2">
      <AccountLink href="/privacy">Privacy</AccountLink>
      <AccountLink href="/terms">Terms</AccountLink>
      <AccountLink href="/login">Already have an account? Log in</AccountLink>
      <AccountLink href="/verify-email">Resend verification</AccountLink>
    </nav>
  </AccountShell>;
}
