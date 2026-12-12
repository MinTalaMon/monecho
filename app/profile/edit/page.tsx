import { requireUser } from "@/lib/session";
import { readProfile } from "@/lib/profiles";
import { ProfileForm } from "@/components/account/profile-form";
import { AccountShell } from "@/components/account/shell";
import { AccountLink } from "@/components/account/auth-form";

export const metadata = { title: "Edit profile · MonEcho" };
export default async function EditProfile() {
  const user = await requireUser();
  return <AccountShell title="Edit profile">
    <ProfileForm profile={await readProfile(user.id)} />
    <AccountLink href="/profile">Back to profile</AccountLink>
  </AccountShell>;
}
