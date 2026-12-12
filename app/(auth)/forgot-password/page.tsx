import { AccountShell } from "@/components/account/shell";
import { AccountLink, AuthForm } from "@/components/account/auth-form";

export const metadata = { title: "Forgot password? · MonEcho" };

export default function Page() {
  
  return <AccountShell title="Forgot password?" description="Enter your account email to request a password reset link.">
    
    
    <AuthForm mode="forgot" />
    <nav aria-label="Account links" className="mt-4 flex flex-wrap gap-x-5 border-t border-border pt-2">
      <AccountLink href="/login">Back to login</AccountLink>
    </nav>
  </AccountShell>;
}
