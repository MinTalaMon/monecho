import { expect, it, vi } from "vitest";
import sharp from "sharp";
import { decodeCover, stageCover } from "../../lib/artwork";
import { maxArtwork } from "../../lib/validations/podcast";

function image(width: number, height: number) {
  return sharp({ create: { width, height, channels: 3, background: "#ffd600" } });
}

it("rejects uploads without R2 configuration before reserving a key", async () => {
  vi.stubEnv("R2_ACCOUNT_ID", "");
  try {
    const bytes = await image(320, 320).png().toBuffer();
    await expect(stageCover(new File([new Uint8Array(bytes)], "cover.png", { type: "image/png" })))
      .rejects.toMatchObject({ status: 503 });
  } finally { vi.unstubAllEnvs(); }
});
it.each(["jpeg", "png", "webp"] as const)("decodes and canonicalizes %s artwork", async format => {
  const bytes = await image(1500, 1500).toFormat(format).toBuffer();
  const result = await decodeCover(new File([new Uint8Array(bytes)], "art", { type: "image/" + format }));
  expect(await sharp(result).metadata()).toMatchObject({ format: "webp", width: 1400, height: 1400 });
});

it("rejects invalid content, incorrect MIME types, invalid dimensions and oversize input", async () => {
  const png = await image(512, 512).png().toBuffer();
  for (const bytes of [Buffer.from("not an image"), png.subarray(0, 64), await image(512, 420).png().toBuffer(),
    await image(128, 128).png().toBuffer(), Buffer.alloc(maxArtwork + 1)]) {
    await expect(decodeCover(new File([new Uint8Array(bytes)], "cover.png", { type: "image/png" }))).rejects.toThrow();
  }
  await expect(decodeCover(new File([new Uint8Array(png)], "cover.jpg", { type: "image/jpeg" }))).rejects.toThrow();
});
