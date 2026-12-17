import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionCookie } from "better-auth/cookies";
import { getAuth } from "./auth";
import { getPool } from "./db";
import { cache } from "react";

export const verifiedSession = cache(async () => {
  const incoming = await headers();
  if (!getSessionCookie(incoming, { cookiePrefix: "monecho" })) return null;
  const session = await getAuth().api.getSession({ headers: incoming });
  if(!session?.user.emailVerified) return null;
  const state=await getPool().query<{role:string;publishing:string|null}>(`SELECT u.role,c.publishing
    FROM "user" u JOIN "session" s ON s."userId"=u.id AND s.id=$2 AND s."expiresAt">now() LEFT JOIN creators c ON c.user_id=u.id
    WHERE u.id=$1 AND NOT u.suspended AND u."emailVerified"`,[session.user.id,session.session.id]);
  if(!state.rowCount) return null;
  return {user:{...session.user,...state.rows[0]},sessionId:session.session.id};
});

export const currentUser=cache(async()=>(await verifiedSession())?.user ?? null);

export async function requireUser(requiredRole?: "creator" | "admin") {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (requiredRole && user.role !== requiredRole && user.role !== "admin") {
    redirect("/profile?access=denied");
  }
  if(requiredRole==="creator" && user.publishing==="suspended") redirect("/profile?access=denied");
  return user;
}
