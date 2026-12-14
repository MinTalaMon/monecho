import type { Track } from "@/lib/listening";

export function registerMediaActions(handlers: Partial<Record<MediaSessionAction,MediaSessionActionHandler>>) {
  const session = navigator.mediaSession;
  if (!session) return () => {};
  const actions = Object.keys(handlers) as MediaSessionAction[];
  for (const key of actions) {
    try { session.setActionHandler(key,handlers[key]!); } catch { /* Support varies by action. */ }
  }
  return () => {
    for (const key of actions) {
      try { session.setActionHandler(key,null); } catch { /* Unsupported action. */ }
    }
    session.metadata = null;
    session.playbackState = "none";
    try { session.setPositionState?.(); } catch { /* No position support. */ }
  };
}

export function metadata(item:Track | null) {
  if (!navigator.mediaSession || typeof MediaMetadata === "undefined") return;
  navigator.mediaSession.metadata = item ? new MediaMetadata({
    title:item.title, artist:item.creator, album:item.podcast,
    artwork:item.art ? [{src:new URL(item.art,location.origin).href,type:"image/webp"}] : [],
  }) : null;
}

export function syncMedia(audio:HTMLAudioElement) {
  const session = navigator.mediaSession;
  if (!session) return;
  session.playbackState = audio.paused ? "paused" : "playing";
  if (Number.isFinite(audio.duration) && audio.duration>0) {
    try {
      session.setPositionState?.({duration:audio.duration,playbackRate:audio.playbackRate,
        position:Math.min(audio.duration,Math.max(0,audio.currentTime))});
    } catch { /* Native audio still works without position support. */ }
  }
}
