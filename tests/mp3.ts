// MPEG-1 Layer III, 44.1 kHz mono, 64 kbps. Empty side information encodes silence.
export function silentMP3() {
  const frame = Buffer.alloc(208);
  frame.set([0xff,0xfb,0x50,0xc0]);
  return Buffer.concat(Array(400).fill(frame));
}
