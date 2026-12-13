import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { InputError } from "./input-error";

const execute = promisify(execFile);
export const maxAudioMB = Number(process.env.MAX_AUDIO_FILE_SIZE_MB || 100);
export const maxAudioBytes = Number.isInteger(maxAudioMB) && maxAudioMB > 0 && maxAudioMB <= 1024
  ? maxAudioMB * 1024 * 1024 : 0;

export async function probeAudio(path: string, size: number) {
  const local = resolve(".tools", "ffprobe.exe");
  const binary = process.env.FFPROBE_PATH || (process.platform === "win32" && existsSync(local) ? local : "ffprobe");
  try {
    const { stdout, stderr } = await execute(binary, [
      "-v", "error", "-max_alloc", "33554432", "-threads", "1", "-protocol_whitelist", "file",
      "-format_whitelist", "mp3", "-count_frames", "-show_entries",
      "format=format_name,duration,size:stream=codec_type,codec_name,sample_rate,channels,bit_rate,nb_read_frames",
      "-of", "json", path,
    ], { timeout: 30000, killSignal: "SIGKILL", maxBuffer: 65536, windowsHide: true,
      env: { NODE_ENV: process.env.NODE_ENV, PATH: process.env.PATH, SystemRoot: process.env.SystemRoot } });
    const { format, streams } = JSON.parse(stdout);
    const stream = streams[0];
    const sampleRate = Number(stream.sample_rate);
    const channels = Number(stream.channels);
    const bitrate = Math.round(Number(stream.bit_rate) / 1000);
    const frames = Number(stream.nb_read_frames);
    const seconds = frames * (sampleRate >= 32000 ? 1152 : 576) / sampleRate;
    const duration = Number(format.duration);
    if (stderr.trim() || format.format_name !== "mp3" || Number(format.size) !== size ||
      streams.length !== 1 || stream.codec_type !== "audio" || stream.codec_name !== "mp3" ||
      ![8000,11025,12000,16000,22050,24000,32000,44100,48000].includes(sampleRate) ||
      ![1,2].includes(channels) || !(bitrate >= 8 && bitrate <= 320) ||
      !(duration > 0 && Number.isFinite(duration)) || !Number.isSafeInteger(frames) || frames < 1 ||
      Math.abs(duration - seconds) > Math.max(1, seconds * 0.1)) throw new Error("Invalid media");
    return { seconds: Math.max(1, Math.round(seconds)), bitrate, sampleRate, channels };
  } catch (error) {
    if (error instanceof Error && "code" in error && ["ENOENT","EPERM","EACCES"].includes(String(error.code))) {
      throw new InputError("FFprobe is unavailable. Configure FFPROBE_PATH on the server.", 503);
    }
    throw new InputError("Audio validation failed. Use a complete MP3 with one audio stream and no embedded images or video.", 422);
  }
}
