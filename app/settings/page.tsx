import { requireUser } from "@/lib/session";
import { AccountShell } from "@/components/account/shell";
import { AccountLink, AuthForm } from "@/components/account/auth-form";

export const metadata = { title: "Account settings · MonEcho" };
export default async function Settings() {
  const user = await requireUser();
  return <AccountShell title="Account settings">
    <dl className="space-y-3">
      <div><dt className="text-sm text-muted-foreground">Verified email</dt><dd className="break-all">{user.email}</dd></div>
      <div><dt className="text-sm text-muted-foreground">Account role</dt><dd className="capitalize">{user.role}</dd></div>
    </dl>
    <nav aria-label="Account links" className="my-4 flex flex-wrap gap-x-5">
      <AccountLink href="/profile">Your profile</AccountLink><AccountLink href="/forgot-password">Reset password</AccountLink>
    </nav>
    <AuthForm mode="logout" />
  </AccountShell>;
}
