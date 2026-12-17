import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { z } from "zod";
import { InputError } from "./input-error.ts";

const config = z.object({
  R2_ACCOUNT_ID: z.string().regex(/^[a-f0-9]{32}$/),
  R2_ACCESS_KEY_ID: z.string().trim().min(1),
  R2_SECRET_ACCESS_KEY: z.string().trim().min(1),
  R2_BUCKET_NAME: z.string().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/),
});

export function artworkConfigured() {
  return config.safeParse(process.env).success;
}

export function bucket() {
  const result = config.safeParse(process.env);
  if (!result.success) throw new InputError("Storage is unavailable. You can still save a draft.", 503);
  const settings = result.data;
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${settings.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    credentials: {
      accessKeyId: settings.R2_ACCESS_KEY_ID,
      secretAccessKey: settings.R2_SECRET_ACCESS_KEY,
    },
  });
  return { client, Bucket: settings.R2_BUCKET_NAME };
}

export async function putCover(Key: string, Body: Buffer) {
  const { client, Bucket } = bucket();
  try {
    await client.send(new PutObjectCommand({ Bucket, Key, Body, ContentType: "image/webp" }),
      { abortSignal: AbortSignal.timeout(20000) });
  } catch {
    throw new InputError("Cover upload failed. Check the storage connection and try again.", 503);
  } finally { client.destroy(); }
}

export async function getCover(Key: string) {
  const { client, Bucket } = bucket();
  try {
    const response = await client.send(new GetObjectCommand({ Bucket, Key }), { abortSignal: AbortSignal.timeout(15000) });
    if (!response.Body || !response.ContentLength || response.ContentLength>5*1024*1024 || response.ContentType!=="image/webp" || response.ContentEncoding) throw new Error("Artwork unavailable.");
    return await response.Body.transformToByteArray();
  } finally { client.destroy(); }
}

export async function removeObject(Key: string) {
  const { client, Bucket } = bucket();
  try {
    await client.send(new DeleteObjectCommand({ Bucket, Key }), { abortSignal: AbortSignal.timeout(5000) });
  } finally { client.destroy(); }
}
