import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionCookie } from "better-auth/cookies";
import { getAuth } from "./auth";

export async function requireUser(requiredRole?: "creator" | "admin") {
  const incoming = await headers();
  if (!getSessionCookie(incoming, { cookiePrefix: "monecho" })) redirect("/login");
  const session = await getAuth().api.getSession({ headers: incoming });
  if (!session?.user.emailVerified) redirect("/login");
  if (requiredRole && session.user.role !== requiredRole && session.user.role !== "admin") {
    redirect("/profile?access=denied");
  }
  return session.user;
}
