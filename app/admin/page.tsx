import { requireUser } from "@/lib/session";
import { AccountShell } from "@/components/account/shell";
import { AccountLink } from "@/components/account/auth-form";

export const metadata = { title: "Administration · MonEcho" };
export default async function Page() {
  await requireUser("admin");
  return <AccountShell title="Administration" description="You have access to this workspace.">
    <AccountLink href="/profile">Back to profile</AccountLink>
  </AccountShell>;
}
