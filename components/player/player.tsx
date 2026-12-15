"use client";

import {EngagementControls} from "../community/controls";
import Link from "next/link";
import Image from "next/image";
import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronUp, Headphones, ListMusic, Moon, Pause, Play, RotateCcw,
  RotateCw, SkipBack, SkipForward, Volume2, VolumeX, X } from "lucide-react";
import { speeds, timeLabel } from "@/lib/listening";
import { usePlayer, useSnapshot } from "./provider";

function PlayButton() {
  const player=usePlayer();
  const {queue,playing,loading,error}=useSnapshot(player.state);
  const active=playing || loading;
  const Icon=active ? Pause : Play;
  return <button className="play" disabled={!queue.length} aria-label={active ? "Pause" : error ? "Retry playback" : "Play"} title={active ? "Pause" : error ? "Retry playback" : "Play"}
    onClick={()=>player.toggle()}><Icon size={20} fill="currentColor"/></button>;
}

function PlayerControls() {
  const player=usePlayer();
  const {index,queue}=useSnapshot(player.state);
  return <div className="transport">
    <button aria-label="Previous episode" disabled={index<=0} onClick={()=>player.move(-1)}><SkipBack fill="currentColor" size={19}/></button>
    <button aria-label="Back 15 seconds" disabled={index<0} onClick={()=>player.skip(-15)}><RotateCcw/><small>15</small></button>
    <PlayButton/>
    <button aria-label="Forward 30 seconds" disabled={index<0} onClick={()=>player.skip(30)}><RotateCw/><small>30</small></button>
    <button aria-label="Next episode" disabled={index+1>=queue.length} onClick={()=>player.move(1)}><SkipForward fill="currentColor" size={19}/></button>
  </div>;
}

function Timeline({mini=false}:{mini?:boolean}) {
  const player=usePlayer();
  const {position,duration,buffered}=useSnapshot(player.clock);
  if (mini) return <progress aria-label="Playback progress" value={position} max={duration || 1}/>;
  const played=100*position/(duration || 1);
  const loaded=100*buffered/(duration || 1);
  return <div className="timeline"><span>{timeLabel(position)}</span>
    <input aria-label="Playback position" type="range" disabled={!duration} min={0} max={duration || 1} step={0.1}
      aria-valuetext={timeLabel(position)+" of "+timeLabel(duration)} value={position}
      style={{backgroundImage:`linear-gradient(to right,var(--primary) ${played}%,var(--muted-foreground) ${played}% ${loaded}%,transparent ${loaded}%)`}}
      onChange={e=>player.seek(e.currentTarget.valueAsNumber)}/>
    <span>{timeLabel(duration)}</span></div>;
}

function Speed() {
  const player=usePlayer();
  const {speed}=useSnapshot(player.state);
  return <select aria-label="Playback speed" title="Playback speed" value={speed} onChange={e=>player.speed(Number(e.target.value))}>
    {speeds.map(value=><option key={value} value={value}>{value}×</option>)}
  </select>;
}

function GuestConsent() {
  const {analytics}=usePlayer();
  const consent=useSnapshot(analytics.consent);
  return consent===null?null:<label className="flex gap-3 items-start text-sm mt-4">
    <input type="checkbox" className="mt-1 size-5 shrink-0" checked={consent}
      onChange={e=>analytics.optIn(e.target.checked)}/>
    Share listening activity for creator statistics using a random ID on this browser. Turn off to forget the ID.
  </label>;
}

function Sleep() {
  const player=usePlayer();
  const {sleep}=useSnapshot(player.state);
  const remaining=useSnapshot(player.remaining);
  return <label className="sleep" title="Sleep timer">
    <Moon size={18}/>{sleep && <span>{sleep==="end" ? "End" : timeLabel(remaining)}</span>}
    <select aria-label="Sleep timer" value={sleep==="end" ? "end" : sleep ? "active" : "off"} onChange={e=>{
      const value=e.target.value;
      player.sleep(value==="off" ? null : value==="end" ? value : Number(value));
    }}>
      <option value="off">Off</option>
      {typeof sleep==="number" && <option value="active" disabled>{timeLabel(remaining)} left</option>}
      {[5,10,15,30,45,60].map(value=><option key={value} value={value}>{value} minutes</option>)}
      <option value="end">End of episode</option>
    </select>
  </label>;
}

function Volume() {
  const player=usePlayer();
  const {muted,volume,volumeSupported}=useSnapshot(player.state);
  return <>
    <button aria-label={muted ? "Unmute" : "Mute"} onClick={()=>player.mute()}>{muted ? <VolumeX size={20}/> : <Volume2 size={20}/>}</button>
    {volumeSupported ? <input type="range" aria-label="Volume" min={0} max={1} step={0.01} value={muted ? 0 : volume}
      onChange={e=>player.volume(e.currentTarget.valueAsNumber)}/> : <small>Device volume</small>}
  </>;
}

function Queue() {
  const player=usePlayer();
  const {queue,index}=useSnapshot(player.state);
  return <section className="queue" aria-label="Playback queue">
    <div className="flex items-center justify-between">
      <h2>Queue</h2>
      <button disabled={queue.length<=(index<0 ? 0 : 1)} onClick={()=>player.clear()}>Clear queue</button>
    </div>
    {!queue.length && <p>Your queue is empty. Add an episode to listen next.</p>}
    {queue.map((item,i)=><div key={item.id} className="queue-item" aria-current={i===index ? "true" : undefined}>
      <button className="queue-title" onClick={()=>player.select(item)}>
        <span>{i===index ? "Current episode" : i<index ? "Previous" : i===index+1 ? "Up next" : "Upcoming"}</span>
        <strong lang="mnw">{item.title}</strong>
      </button>
      {i!==index && <>
        <button aria-label={"Move up "+item.title} disabled={i===0 || i===index+1} onClick={()=>player.reorder(i,-1)}><ArrowUp size={18}/></button>
        <button aria-label={"Move down "+item.title} disabled={i===queue.length-1 || i===index-1} onClick={()=>player.reorder(i,1)}><ArrowDown size={18}/></button>
        <button aria-label={"Remove "+item.title} onClick={()=>player.remove(item.id)}><X size={18}/></button>
      </>}
    </div>)}
  </section>;
}

export function AudioPlayer() {
  const player=usePlayer();
  const state=useSnapshot(player.state);
  const warning=useSnapshot(player.history.warning);
  const [queue,setQueue]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const item=state.queue[state.index];
  const status=state.error || (state.buffering ? "Buffering…" : state.loading ? "Loading audio…" : "");
  function expand(showQueue:boolean) {
    setQueue(showQueue);
    dialog.current?.showModal();
    if (dialog.current) dialog.current.scrollTop=0;
  }
  return <section className="player" aria-label="Audio player">
    <div className="episode-info">
      {item?.art ? <Image alt="" src={item.art} unoptimized width={58} height={58}/> : <Headphones size={24}/>}
      {item ? <div><Link lang="mnw" href={"/episodes/"+item.id}>{item.title}</Link><span role="status">{status || item.podcast}</span></div> :
        <div><strong>Nothing playing</strong><span>{state.queue.length ? "Press play to start" : "Choose an episode"}</span></div>}
    </div>
    <div className="desktop-controls"><PlayerControls/><Timeline/></div>
    <div className="player-tools">
      <Speed/><button aria-label="Open queue" onClick={()=>expand(true)}><ListMusic size={21}/></button>
      <Sleep/><Volume/>
      <button aria-label="Expand player" onClick={()=>expand(false)}><ChevronUp/></button>
    </div>
    <div className="mini-controls">
      <Timeline mini/><PlayButton/>
      <button aria-label="Expand player" onClick={()=>expand(false)}><ChevronUp/></button>
    </div>
    {(state.notice || warning) && <div className="player-notice" role="status">
      {state.notice || warning}
      {!state.notice && !player.history.guest && <button onClick={player.history.retry}>Retry sync</button>}
    </div>}
    <dialog ref={dialog} className="expanded" aria-label="Expanded player">
      <div className="flex items-center justify-between">
        <strong>{state.playing ? "Now playing" : "Player"}</strong>
        <button aria-label="Close player" onClick={()=>dialog.current?.close()}><X/></button>
      </div>
      {item && !queue && item.art && <Image className="large-art" src={item.art} alt={item.title+" artwork"} width={400} height={400} unoptimized/>}
      <h2 lang={item ? "mnw" : "en"}>{item?.title || "Nothing playing"}</h2>
      <p>{item?.podcast}</p>
      {status && <p role="status">{status}</p>}
      {item && <EngagementControls id={item.id} title={item.title}/>}
      <Timeline/><PlayerControls/>
      <div className="expanded-tools">
        <Speed/><Sleep/>
        <button aria-expanded={queue} onClick={()=>setQueue(!queue)}><ListMusic size={19}/> Queue</button>
      </div>
      <div className="expanded-tools"><Volume/></div>
      {queue && <Queue/>}
      <GuestConsent/>
    </dialog>
  </section>;
}
