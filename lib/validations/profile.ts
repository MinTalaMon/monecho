import { z } from "zod";

export const displayName = z.string().trim().min(1, "Enter a display name.").max(80, "Use at most 80 characters.");
const avatar = z.url({ protocol: /^https$/ }).max(2048).refine((value) => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return !url.username && !url.password;
}, "Use an HTTPS image URL without credentials.").transform((value) => new URL(value).href)
  .pipe(z.string().max(2048));

export const profileSchema = z.object({
  displayName,
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,32}$|^$/, "Use 3–32 letters, numbers or underscores."),
  biography: z.string().trim().max(500, "Keep your biography within 500 characters."),
  avatarUrl: z.union([z.literal(""), avatar]),
  preferredLanguage: z.enum(["mnw", "en", "my"]),
});

export const languages = { mnw: "Mon", en: "English", my: "Burmese" };
export type Profile = z.infer<typeof profileSchema>;
