"use client";

import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { PlayerController } from "./controller";
import type { Snapshot } from "./history";

const Context = createContext<PlayerController | null>(null);

export function AudioProvider({ scope, children }: { scope:string; children:ReactNode }) {
  const [player] = useState(()=>new PlayerController(scope));
  const audio = useRef<HTMLAudioElement>(null);
  useEffect(()=>player.attach(audio.current!),[player]);
  return <Context.Provider value={player}>
    <audio ref={audio} preload="none" aria-hidden="true" data-listener="true"/>
    {children}
  </Context.Provider>;
}

export function usePlayer() {
  const player = useContext(Context);
  if (!player) throw new Error("Missing AudioProvider");
  return player;
}

export function useSnapshot<T>(source:Snapshot<T>) {
  return useSyncExternalStore(source.subscribe,source.read,source.initial);
}
