"use client";

import { useRef, useState, type ReactNode } from "react";
import { ChevronUp, ListMusic, Play, RotateCcw, RotateCw, SkipBack, SkipForward, Volume2, X, Headphones } from "lucide-react";

function PlayerControls() {
  return <div className="transport">
    <button disabled aria-label="Previous episode"><SkipBack fill="currentColor" size={19}/></button>
    <button disabled aria-label="Back 15 seconds"><RotateCcw/><small>15</small></button>
    <button className="play" disabled aria-label="Play or pause unavailable"><Play size={21} fill="currentColor"/></button>
    <button disabled aria-label="Forward 30 seconds"><RotateCw/><small>30</small></button>
    <button disabled aria-label="Next episode"><SkipForward fill="currentColor" size={19}/></button>
  </div>;
}

function Timeline({ duration }: { duration: string }) {
  return <div className="timeline"><span>0:00</span><input aria-label="Playback progress" type="range" disabled value={0}/><span>{duration}</span></div>;
}

export function AudioPlayer({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  function expand(showQueue: boolean) {
    setQueue(showQueue);
    dialog.current?.showModal();
  }
  return <>
    {children}
    <section className="player" aria-label="Audio player preview">
      <div className="episode-info"><Headphones size={26}/><div><strong>Nothing playing</strong><span>Player preview</span></div></div>
      <div className="desktop-controls"><PlayerControls/><Timeline duration="0:00"/></div>
      <div className="player-tools">
        <button disabled aria-label="Playback speed">1×</button>
        <button aria-label="Open queue" onClick={() => expand(true)}><ListMusic size={21}/></button>
        <Volume2 size={20}/><input type="range" defaultValue={75} disabled aria-label="Volume"/>
      </div>
      <div className="mini-controls">
        <progress aria-label="Preview progress" value={0} max={100}/>
        <button className="play" disabled aria-label="Play or pause unavailable"><Play size={17} fill="currentColor"/></button>
        <button aria-label="Expand player" onClick={() => expand(false)}><ChevronUp/></button>
      </div>
      <dialog ref={dialog} className="expanded" aria-label="Expanded player">
        <div className="flex items-center justify-between"><strong>Player preview</strong>
          <button aria-label="Close player" onClick={() => dialog.current?.close()}><X/></button></div>
        <h2>Nothing playing</h2>
        <Timeline duration="0:00"/><PlayerControls/>
        <div className="flex items-center justify-between">
          <button disabled aria-label="Playback speed">1×</button>
          <button aria-expanded={queue} onClick={() => setQueue(!queue)}><ListMusic size={19}/> Queue</button>
        </div>
        <p role="status">{queue ? "The queue will be available with audio playback." : "Audio playback is unavailable in this preview."}</p>
      </dialog>
    </section>
  </>;
}
