import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { probeAudio } from "../../lib/audio-probe";
import { silentMP3 } from "../mp3";

it("decodes MP3 frames, rejects malformed media and fails closed without FFprobe", async () => {
  const root = await mkdtemp(join(tmpdir(),"monecho-probe-"));
  try {
    const file = join(root,"sample.mp3");
    const bytes = silentMP3();
    await writeFile(file,bytes);
    await expect(probeAudio(file,bytes.length)).resolves.toEqual({ seconds:10,bitrate:64,sampleRate:44100,channels:1 });
    await expect(probeAudio(file,42)).rejects.toMatchObject({status:422});
    await writeFile(file,"not an MP3");
    await expect(probeAudio(file,10)).rejects.toMatchObject({status:422});
    vi.stubEnv("FFPROBE_PATH",join(root,"missing-binary"));
    await expect(probeAudio(file,10)).rejects.toMatchObject({status:503});
  } finally {
    vi.unstubAllEnvs();
    await rm(root,{recursive:true,force:true});
  }
},30000);
