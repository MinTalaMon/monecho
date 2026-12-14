export type Track = {
  id: string; title: string; podcast: string; creator: string; seconds: number; art: string | null;
};
export type Progress = { position: number; completed: boolean; at: number };
export type Entry = Track & { progress: Progress | null };

export const saveInterval = 15_000;
export const completionRatio = 0.95;
export const speeds = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
export const queueLimit = 50;
export const guestLimit = 50;

export function trackOf(item: Omit<Track,"seconds"> & { seconds: number | null }): Track {
  const { id, title, podcast, creator, seconds, art } = item;
  return { id, title, podcast, creator, seconds: seconds ?? 0, art };
}

export function progressAt(time: number, duration: number, ended: boolean, at: number): Progress {
  const position = ended ? duration : Math.max(0, Math.min(time, duration));
  return { position, completed: ended || position >= duration * completionRatio, at };
}

export function timeLabel(seconds: number) {
  const s = Math.floor(Math.max(0, seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  return (h ? h + ":" + String(m).padStart(2,"0") : m) + ":" + String(s % 60).padStart(2,"0");
}
