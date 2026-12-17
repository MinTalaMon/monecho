"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/session";
import { saveCreator, changeStatus } from "@/lib/manage";
import { creatorSchema, transitions, InputError, type Action } from "@/lib/validations/podcast";

export async function updateCreator(data: FormData, create: boolean) {
  if (!(data instanceof FormData) || typeof create !== "boolean") return "Invalid creator form.";
  const user = await requireUser(create ? undefined : "creator");
  const values = creatorSchema.safeParse(Object.fromEntries(data));
  if (!values.success) return values.error.issues[0].message;
  try {
    await saveCreator(user.id, values.data, create);
  } catch (error) {
    if(error instanceof InputError) return error.message;
    if (error instanceof Error && "code" in error && error.code === "23505") {
      return "That username or account already has a creator profile.";
    }
    return "We couldn’t save your creator profile. Try again.";
  }
  revalidatePath("/", "layout");
  return null;
}

export async function setPublication(id: string, action: Action) {
  const user = await requireUser("creator");
  if (!z.uuid().safeParse(id).success || typeof action !== "string" || !Object.hasOwn(transitions, action)) return "Invalid change.";
  try {
    await changeStatus(user.id, id, action);
  } catch (error) {
    return error instanceof InputError ? error.message : "We couldn’t change this podcast. Try again.";
  }
  revalidatePath("/", "layout");
  return null;
}
