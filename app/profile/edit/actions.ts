"use server";

import { requireUser } from "@/lib/session";
import { writeProfile } from "@/lib/profiles";
import { profileSchema } from "@/lib/validations/profile";
import { revalidatePath } from "next/cache";

export async function saveProfile(form: FormData) {
  const user = await requireUser();
  const result = profileSchema.safeParse(Object.fromEntries(form));
  if (!result.success) return { ok: false, message: result.error.issues[0].message };
  try {
    await writeProfile(user.id, result.data);
  } catch (error) {
    const duplicate = error instanceof Error && "code" in error && error.code === "23505";
    return { ok: false, message: duplicate ? "That username is already taken." : "Could not save your profile. Try again." };
  }
  revalidatePath("/profile");
  revalidatePath("/profile/edit");
  return { ok: true, message: "Profile saved." };
}
