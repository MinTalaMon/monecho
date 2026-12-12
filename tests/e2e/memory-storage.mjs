// Loaded only by the Playwright production server. No SDK request leaves the test process.
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";

const objects = new Map();
S3Client.prototype.send = async function (command) {
  const { Key, Bucket, Body } = command.input;
  if (Bucket !== "in-memory-test-only") throw new Error("Unexpected bucket during tests.");
  if (command instanceof PutObjectCommand) objects.set(Key, Body);
  else if (command instanceof DeleteObjectCommand) objects.delete(Key);
  else if (command instanceof GetObjectCommand && objects.has(Key)) {
    return { Body: { transformToByteArray: async () => objects.get(Key) } };
  } else throw new Error("Unknown test object or operation.");
  return {};
};
