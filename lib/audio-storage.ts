import { CopyObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createWriteStream } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import type { Readable } from "node:stream";
import { bucket } from "./storage";
import { InputError } from "./input-error";
import { probeAudio, maxAudioBytes } from "./audio-probe";

export const uploadTTL = 600;
export const playbackTTL = 300;
const ContentType = "audio/mpeg";

export async function signAudio(Key: string, size?: number) {
  const prefix=size===undefined?"audio/":"incoming/";
  if(!Key.startsWith(prefix) || !/^[0-9a-f-]{36}\.mp3$/.test(Key.slice(prefix.length)) ||
    (size!==undefined && (!Number.isSafeInteger(size) || size<1 || size>maxAudioBytes)))
    throw new InputError("Invalid media grant.");
  const { client, Bucket } = bucket();
  try {
    return size === undefined
      ? await getSignedUrl(client, new GetObjectCommand({ Bucket, Key }), { expiresIn: playbackTTL })
      : await getSignedUrl(client, new PutObjectCommand({ Bucket, Key, ContentType, ContentLength: size, IfNoneMatch: "*" }),
          { expiresIn: uploadTTL, signableHeaders: new Set(["content-type", "content-length", "if-none-match"]) });
  } finally { client.destroy(); }
}

export async function checkAudio(Key: string, size: number) {
  const { client, Bucket } = bucket();
  try {
    const head = await client.send(new HeadObjectCommand({ Bucket, Key }), { abortSignal: AbortSignal.timeout(8000) });
    if (head.ContentLength !== size || head.ContentType !== ContentType || !head.ETag || head.ContentEncoding) {
      throw new InputError("Stored audio does not match the registered file.", 422);
    }
    return head.ETag;
  } catch (error) {
    if (error instanceof InputError) throw error;
    throw new InputError("Audio could not be found in storage. Check the upload and try again.", 503);
  } finally { client.destroy(); }
}

let running = 0;
export async function validateUpload(staging: string, delivery: string, size: number, etag: string) {
  if (size < 1 || size > maxAudioBytes) throw new InputError("Audio exceeds the configured limit.", 413);
  if (running >= 2) throw new InputError("Audio validation is busy. Try again shortly.", 503);
  const { client, Bucket } = bucket();
  running++;
  let directory: string | undefined;
  try {
    directory = await mkdtemp(join(tmpdir(), "monecho-audio-"));
    const file = join(directory, "source.mp3");
    const abortSignal = AbortSignal.timeout(90000);
    const object = await client.send(new GetObjectCommand({ Bucket, Key: staging, IfMatch: etag }), { abortSignal });
    if (!object.Body || object.ContentLength !== size || object.ContentType !== ContentType || object.ContentEncoding) {
      throw new InputError("Audio changed during validation.", 422);
    }
    let bytes = 0;
    await pipeline(object.Body as Readable, async function* (source) {
      for await (const chunk of source) {
        bytes += chunk.length;
        if (bytes > size) throw new InputError("Invalid object size.", 413);
        yield chunk;
      }
    }, createWriteStream(file, { flags: "wx", mode: 0o600 }), { signal: abortSignal });
    if (bytes !== size) throw new InputError("Incomplete audio transfer.", 422);
    const metadata = await probeAudio(file, size);
    // The browser can only create the staging object. Promote that exact version within R2.
    await client.send(new CopyObjectCommand({
      Bucket, Key: delivery, CopySource: Bucket + "/" + staging, CopySourceIfMatch: etag,
      MetadataDirective: "REPLACE", ContentType, CacheControl: "private, no-store",
    }), { abortSignal: AbortSignal.timeout(30000) });
    await checkAudio(delivery, size);
    return metadata;
  } catch (error) {
    if (error instanceof InputError) throw error;
    throw new InputError("Audio transfer failed during validation. Retry the upload.", 503);
  } finally {
    running--;
    client.destroy();
    if (directory) await rm(directory, { recursive: true, force: true, maxRetries: 3 });
  }
}
