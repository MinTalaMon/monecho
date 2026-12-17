import { Resend } from "resend";
import { z } from "zod";

export type AccountEmail = { purpose: "verify" | "reset"; to: string; url: string };

export function emailConfigured() {
  if (process.env.RESEND_BASE_URL && !(process.env.MONECHO_TEST==="loopback" &&
      process.env.RESEND_API_KEY==="test-local-mail-only" && /^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(process.env.RESEND_BASE_URL)))
    return false;
  return Boolean(process.env.RESEND_API_KEY?.trim()) && z.email().safeParse(process.env.EMAIL_FROM).success;
}

export async function sendAccountEmail({ purpose, to, url }: AccountEmail) {
  if (!emailConfigured()) throw new Error("Account email is unavailable.");
  const verify = purpose === "verify";
  const subject = verify ? "Verify your MonEcho email address" : "Reset your MonEcho password";
  const message = verify
    ? "Open the following link within one hour to verify your email address."
    : "Open the following link within 30 minutes to choose a new password.";
  const result = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: `MonEcho <${process.env.EMAIL_FROM}>`,
    to, subject,
    text: `${message}\n\n${url}\n\nIf you did not request this, you can ignore this email.\n\nMonEcho`,
  });
  if (result.error) throw new Error("Account email could not be delivered.");
}
