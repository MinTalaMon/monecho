import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionCookie } from "better-auth/cookies";
import { getAuth } from "./auth";
import { cache } from "react";

export const currentUser = cache(async () => {
  const incoming = await headers();
  if (!getSessionCookie(incoming, { cookiePrefix: "monecho" })) return null;
  const session = await getAuth().api.getSession({ headers: incoming });
  return session?.user.emailVerified ? session.user : null;
});

export async function requireUser(requiredRole?: "creator" | "admin") {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (requiredRole && user.role !== requiredRole && user.role !== "admin") {
    redirect("/profile?access=denied");
  }
  return user;
}
