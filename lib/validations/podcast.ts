import { z } from "zod";
import { profileSchema } from "./profile";

export const creatorSchema = profileSchema.pick({ displayName: true, biography: true, avatarUrl: true }).extend({
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9_-]{2,31}$/,
    "Choose 3–32 letters, numbers, underscores or hyphens. Start with a letter or number."),
});

export const podcastSchema = z.object({
  title: z.string().trim().min(1, "Enter a podcast title.").max(150),
  description: z.string().trim().max(4000),
  language: z.literal("mnw"),
  categories: z.array(z.uuid()).max(100).transform(ids => [...new Set(ids)]),
});

export const transitions = {
  publish: { from: ["draft"], to: "published" },
  unpublish: { from: ["published"], to: "draft" },
  archive: { from: ["draft", "published"], to: "archived" },
  restore: { from: ["archived"], to: "draft" },
} as const;
export type Action = keyof typeof transitions;
export type Status = "draft" | "published" | "archived";
export const maxArtwork = 5 * 1024 * 1024;
export const artworkTypes = ["image/jpeg", "image/png", "image/webp"];

export class InputError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}
