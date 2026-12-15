"use client";

import { useEffect } from "react";
import { ListEnd, ListPlus, Pause, Play, RotateCcw } from "lucide-react";
import { timeLabel, type Track } from "@/lib/listening";
import { usePlayer, useSnapshot } from "./provider";

export function TrackButton({ track, variant="row" }: {track:Track; variant?:"row"|"cover"|"latest"|"detail"|"history"}) {
  const player=usePlayer();
  const state=useSnapshot(player.state);
  const current=state.queue[state.index]?.id===track.id;
  const playing=current && (state.playing || state.loading);
  const progress=useSnapshot(player.history.progress).get(track.id);
  useEffect(()=>player.history.observe(track.id),[track.id,player]);
  const label=playing ? "Pause" : current && state.error ? "Retry" : progress?.completed ? "Replay" :
    progress?.position ? "Resume" : variant==="latest" ? "Play latest" : "Play";
  const Icon=playing ? Pause : Play;
  const compact=variant==="cover" || variant==="row";
  const button=<button className={"pill primary track-play" + (compact ? " icon-play" : "")}
    title={label+" · "+track.title} aria-label={label+" "+track.title}
    onClick={()=>player.select(track,label==="Replay")}>
    <Icon size={18} fill="currentColor" aria-hidden="true"/>{!compact && label}
  </button>;
  if (variant==="latest" || variant==="cover") return button;
  return <div className="track-actions">
    {button}
    {variant!=="row" && <button className="track-icon" aria-label={"Restart "+track.title} title="Restart episode"
      onClick={()=>player.select(track,true)}><RotateCcw size={19}/></button>}
    {!current && <>
      <button className="track-icon" disabled={state.restoring} aria-label={"Play next "+track.title} title="Play next" onClick={()=>player.add(track,true)}><ListEnd size={20}/></button>
      <button className="track-icon" disabled={state.restoring} aria-label={"Add to queue "+track.title} title="Add to queue" onClick={()=>player.add(track)}><ListPlus size={21}/></button>
    </>}
  </div>;
}

export function TrackProgress({track}:{track:Track}) {
  const player=usePlayer();
  const progress=useSnapshot(player.history.progress).get(track.id);
  if (!progress || progress.duration!==track.seconds) return null;
  return <div className="track-progress">
    <progress value={progress.position} max={track.seconds} aria-label={"Listening progress for "+track.title}/>
    <span>{progress.completed ? "Completed" : timeLabel(Math.ceil(track.seconds-progress.position))+" remaining"}</span>
  </div>;
}
