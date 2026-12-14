"use client";

import { useRef, useState } from "react";

export function AudioPreview({ id, title }: { id: string; title: string }) {
  const position = useRef(0);
  const resume = useRef(false);
  const retried = useRef(false);
  const [error, setError] = useState(false);
  return <div className="my-4">
    <audio aria-label={"Listen to " + title} controls preload="none" className="w-full max-w-md"
      src={`/api/episodes/${id}/playback?preview=1`}
      onTimeUpdate={event => {
        const audio = event.currentTarget;
        if (!audio.error && audio.currentTime > 0) position.current = audio.currentTime;
      }}
      onPlay={() => { resume.current = true; }}
      onPause={event => { if (!event.currentTarget.error) resume.current = false; }}
      onPlaying={() => { retried.current = false; setError(false); }}
      onError={event => {
        const audio = event.currentTarget;
        if (retried.current) { setError(true); return; }
        // Seeking after a signed URL expires needs a new permission check.
        retried.current = true;
        const time = position.current;
        const play = resume.current;
        audio.onloadedmetadata = () => {
          audio.onloadedmetadata = null;
          audio.currentTime = time;
          if (play) void audio.play().catch(() => setError(true));
        };
        audio.preload = "metadata";
        audio.load();
      }}/>
    {error && <p role="alert">Audio unavailable. Reload the page to check access and try again.</p>}
  </div>;
}
