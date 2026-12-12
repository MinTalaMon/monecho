import Image from "next/image";
import { AccountShell } from "@/components/account/shell";
import { AccountLink } from "@/components/account/auth-form";
import { requireUser } from "@/lib/session";
import { readProfile } from "@/lib/profiles";
import { languages } from "@/lib/validations/profile";

export const metadata = { title: "Your profile · MonEcho" };

export default async function ProfilePage(props: PageProps<"/profile">) {
  const user = await requireUser();
  const profile = await readProfile(user.id);
  const query = await props.searchParams;
  return <AccountShell title="Your profile">
    {query.access === "denied" && <p role="alert" className="feedback-error mb-4">Your account does not have access to that area.</p>}
    {profile.avatarUrl && <Image unoptimized src={profile.avatarUrl} width={72} height={72} referrerPolicy="no-referrer"
      alt="" className="mb-4 size-[72px] rounded-full object-cover" />}
    <h2 className="break-words text-2xl font-semibold">{profile.displayName}</h2>
    {profile.username && <p className="text-muted-foreground">@{profile.username}</p>}
    {profile.biography && <p className="my-4 whitespace-pre-wrap break-words">{profile.biography}</p>}
    <p className="my-4 text-sm">Preferred language · {languages[profile.preferredLanguage]}</p>
    <nav aria-label="Account links" className="flex flex-wrap gap-x-5 border-t border-border">
      <AccountLink href="/profile/edit">Edit profile</AccountLink><AccountLink href="/settings">Account settings</AccountLink>
      {user.role === "user" ? <AccountLink href="/become-creator">Become a creator</AccountLink> : <AccountLink href="/studio">Creator Studio</AccountLink>}
      {user.role === "admin" && <AccountLink href="/admin">Administration</AccountLink>}
    </nav>
  </AccountShell>;
}
