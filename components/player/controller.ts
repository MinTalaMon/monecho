import { PlaybackAnalytics } from "./analytics";
import { queueLimit, saveInterval, speeds, trackOf, type Track } from "@/lib/listening";
import { ListenerHistory, readLocal, Snapshot, validId, writeLocal } from "./history";
import { metadata, registerMediaActions, syncMedia } from "./media-session";

type State = {
  restoring:boolean; queue:Track[]; index:number; playing:boolean; loading:boolean; buffering:boolean; error:string;
  speed:number; volume:number; muted:boolean; volumeSupported:boolean;
  sleep:number | "end" | null; notice:string;
};
const initial:State = {
  restoring:true,queue:[],index:-1,playing:false,loading:false,buffering:false,error:"",
  speed:1,volume:0.75,muted:false,volumeSupported:true,sleep:null,notice:"",
};
const empty = { position:0,duration:0,buffered:0 };

export class PlayerController {
  readonly state = new Snapshot<State>(initial);
  readonly clock = new Snapshot(empty);
  readonly remaining = new Snapshot(0);
  readonly analytics: PlaybackAnalytics;
  readonly history: ListenerHistory;
  private queueKey:string;
  private audio!:HTMLAudioElement;
  private intent = false;
  private started = false;
  private source = "";
  private pendingSeek = 0;
  private retries = 0;
  private recoveredAt = 0;
  private lastSave = 0;
  private lastPosition = -1;
  private session = 0;
  private timer?: number;
  private pausedSeekTimer?: number;
  private noticeTimer?: number;
  private automatic = false;

  constructor(scope:string) {
    this.queueKey = "queue:"+scope;
    this.history = new ListenerHistory(scope);
    this.analytics = new PlaybackAnalytics(scope);
  }
  get current() { const {queue,index} = this.state.read(); return queue[index]; }
  private patch(update:Partial<State>) { this.state.set({...this.state.read(),...update}); }

  attach(audio:HTMLAudioElement) {
    this.audio = audio;
    this.history.init();
    const settings = readLocal("preferences");
    const speed = speeds.includes(settings?.speed) ? settings.speed : 1;
    const volume = typeof settings?.volume==="number" && settings.volume>=0 && settings.volume<=1 ? settings.volume : 0.75;
    let volumeSupported = true;
    try {
      audio.volume = 0.5;
      volumeSupported = audio.volume===0.5;
      audio.volume = volume;
    } catch { volumeSupported = false; }
    audio.muted = settings?.muted === true;
    audio.defaultPlaybackRate = audio.playbackRate = speed;
    this.patch({speed,volume:audio.volume,muted:audio.muted,volumeSupported});
    const controller = new AbortController();
    const options = {signal:controller.signal};
    this.analytics.attach(audio,()=>this.current,controller.signal);
    const on = (event:string, callback:()=>void) => audio.addEventListener(event,callback,options);
    on("loadedmetadata",()=>{
      if (!this.current || !this.source) return;
      audio.playbackRate = this.state.read().speed;
      if (this.pendingSeek) this.seek(this.pendingSeek);
      this.pendingSeek = 0;
      this.tick();
    });
    on("playing",()=>{
      if (!this.intent || this.checkSleep()) { audio.pause(); return; }
      this.started = true;
      this.analytics.playing();
      this.lastSave = Date.now();
      this.patch({playing:true,loading:false,buffering:false,error:""});
      syncMedia(audio);
    });
    on("pause",()=>{
      if (!audio.paused || audio.error || audio.ended || this.state.read().loading) return;
      this.intent = false;
      this.save();
      this.patch({playing:false,buffering:false});
      syncMedia(audio);
    });
    on("waiting",()=>{ if (this.intent) this.patch({buffering:true}); });
    on("canplay",()=>this.patch({buffering:false}));
    on("timeupdate",this.tick);
    on("progress",this.tick);
    on("durationchange",this.tick);
    on("seeked",()=>{
      this.tick();
      clearTimeout(this.pausedSeekTimer);
      if (audio.paused && !audio.ended) this.pausedSeekTimer=window.setTimeout(()=>this.save(),400);
    });
    on("volumechange",()=>this.preferences());
    on("ratechange",()=>this.preferences());
    on("ended",()=>{
      if (!audio.ended) return;
      this.analytics.end();
      this.save(true);
      this.started = this.intent = false;
      this.patch({playing:false,loading:false,buffering:false});
      syncMedia(audio);
      if (this.state.read().sleep==="end") { this.sleep(null); return; }
      if (!this.checkSleep()) this.move(1,true);
    });
    on("error",()=>{ if (audio.error && this.source) void this.recover(); });
    document.addEventListener("visibilitychange",()=>{
      this.checkSleep();
      if (document.hidden) this.save();
    },options);
    window.addEventListener("pagehide",()=>this.save(),options);
    window.addEventListener("pageshow",this.checkSleep,options);
    window.addEventListener("online",this.history.retry,options);
    document.addEventListener("play",event=>{
      if (event.target instanceof HTMLAudioElement && event.target!==audio) this.pause();
    },{...options,capture:true});
    const release = registerMediaActions({
      play:()=>this.play(), pause:()=>this.pause(), nexttrack:()=>this.move(1), previoustrack:()=>this.move(-1),
      seekbackward:d=>this.skip(-(d.seekOffset ?? 15)),seekforward:d=>this.skip(d.seekOffset ?? 30),
      seekto:d=>{ if (d.seekTime!==undefined) this.seek(d.seekTime); },
    });
    void this.restore(controller.signal).finally(()=>{
      if (!controller.signal.aborted) this.patch({restoring:false});
    });
    return ()=>{
      controller.abort();
      this.session++;
      clearInterval(this.timer);
      clearTimeout(this.noticeTimer);
      clearTimeout(this.pausedSeekTimer);
      release();
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    };
  }

  private async restore(signal:AbortSignal) {
    const stored = readLocal(this.queueKey);
    if (!Array.isArray(stored?.ids)) return;
    const ids = [...new Set<string>(stored.ids.filter(validId))].slice(0,queueLimit);
    try {
      const items = await this.history.lookup(ids);
      if (signal.aborted || this.state.read().queue.length) return;
      const queue = ids.flatMap(id=>{
        const item = items.find(t=>t.id===id);
        return item ? [trackOf(item)] : [];
      });
      this.setQueue(queue,stored.current);
      if (queue.length !== ids.length) this.notify("Unavailable episodes were removed from the queue.");
      if (this.current) {
        this.clock.set({position:this.resumeAt(this.current),duration:this.current.seconds,buffered:0});
      }
    } catch { if (!signal.aborted) this.notify("Couldn’t restore the queue. Reload when online."); }
  }

  private setQueue(queue:Track[], current?:string) {
    const index = queue.findIndex(t=>t.id===current);
    this.patch({queue,index});
    writeLocal(this.queueKey,{ids:queue.map(t=>t.id),current:queue[index]?.id});
  }
  notify(message:string) {
    clearTimeout(this.noticeTimer);
    this.patch({notice:message});
    this.noticeTimer = window.setTimeout(()=>this.patch({notice:""}),3500);
  }
  playlist(tracks:Track[],play:boolean) {
    if (!tracks.length) return;
    if (play) {
      this.save();
      this.analytics.end();
      this.setQueue(tracks);
      this.select(tracks[0]);
      return;
    }
    const queue=this.state.read().queue;
    const extra=tracks.filter(item=>!queue.some(t=>t.id===item.id));
    if (queue.length+extra.length>queueLimit) return this.notify("Not enough queue space. Remove episodes first.");
    this.setQueue([...queue,...extra],this.current?.id);
    this.notify(extra.length ? "Added "+extra.length+" to queue" : "Already in queue");
  }
  add(track:Track, next=false) {
    const current = this.current?.id;
    if (track.id===current) return this.notify("Already selected.");
    const queue = this.state.read().queue.filter(t=>t.id!==track.id);
    if (queue.length>=queueLimit) return this.notify("Queue full. Remove an episode first.");
    const index = queue.findIndex(t=>t.id===current);
    queue.splice(next ? index+1 : queue.length,0,track);
    this.setQueue(queue,current);
    this.notify(next ? "Playing next" : "Added to queue");
  }
  reorder(index:number, delta:number) {
    const queue = [...this.state.read().queue];
    if (!queue[index] || !queue[index+delta]) return;
    queue.splice(index+delta,0,...queue.splice(index,1));
    this.setQueue(queue,this.current?.id);
  }
  remove(id:string) {
    if (this.current?.id===id) return;
    this.setQueue(this.state.read().queue.filter(t=>t.id!==id),this.current?.id);
  }
  clear() { this.setQueue(this.current ? [this.current] : [],this.current?.id); }

  private resumeAt(item:Track) {
    const p = this.history.progress.read().get(item.id);
    return p && !p.completed && item.seconds===p.duration ? p.position : 0;
  }
  select(item:Track, restart=false, automatic=false) {
    if (this.current?.id===item.id && !restart) { this.toggle(); return; }
    this.save();
    this.analytics.end();
    const {queue,index} = this.state.read();
    const list = [...queue];
    if (!list.some(t=>t.id===item.id)) {
      list.splice(index+1,0,item);
      if (list.length>queueLimit) list.splice(index>=0 ? 0 : list.length-1,1);
    }
    this.setQueue(list,item.id);
    this.automatic = automatic;
    this.lastPosition = -1;
    this.retries = 0;
    this.load(restart ? 0 : this.resumeAt(item),true);
  }
  move(delta:number,automatic=false) {
    const {queue,index} = this.state.read();
    const item = queue[index+delta];
    if (item) this.select(item,false,automatic);
  }
  private load(position:number,play:boolean) {
    const item = this.current;
    if (!item) return;
    this.session++;
    clearTimeout(this.pausedSeekTimer);
    this.intent = play;
    this.started = false;
    this.pendingSeek = position;
    this.patch({loading:true,playing:false,error:"",buffering:false});
    this.clock.set({position,duration:item.seconds,buffered:0});
    this.audio.pause();
    this.source = "/api/episodes/"+item.id+"/playback";
    this.audio.src = this.source;
    this.audio.playbackRate = this.state.read().speed;
    metadata(item);
    if (play) this.start();
    else { this.audio.load(); this.patch({loading:false}); }
  }
  private start() {
    const token = this.session;
    clearTimeout(this.pausedSeekTimer);
    this.intent = true;
    for (const other of document.querySelectorAll("audio")) if (other!==this.audio) other.pause();
    this.audio.play().catch((error:DOMException)=>{
      if (token!==this.session || !this.intent || this.audio.error || error.name==="AbortError") return;
      this.intent = false;
      this.patch({loading:false,playing:false,buffering:false,error:error.name==="NotAllowedError" ?
        "Press play to continue." : "Playback failed. Try again."});
    });
  }
  play() {
    if (!this.current) { this.move(1); return; }
    this.automatic = false;
    if (this.state.read().error || !this.source || this.audio.ended) {
      this.retries=0;
      this.load(this.audio.ended ? 0 : this.clock.read().position,true);
    } else this.start();
  }
  pause() {
    this.intent=false;
    this.audio.pause();
    this.save();
    this.patch({playing:false,loading:false,buffering:false});
    syncMedia(this.audio);
  }
  toggle() { if (this.intent || !this.audio.paused) this.pause(); else this.play(); }

  private async recover() {
    const token = this.session;
    const item = this.current;
    const time = this.clock.read().position;
    // Permit another renewal later in a long episode, never an immediate retry loop.
    if (this.retries && this.started && Date.now()-this.recoveredAt>60000) this.retries=0;
    if (this.retries++===0 && navigator.onLine) {
      this.recoveredAt=Date.now();
      this.load(time,this.intent);
      return;
    }
    if (this.automatic && this.intent && navigator.onLine) {
      try {
        const live = await this.history.lookup([item.id]);
        if (token!==this.session || !this.intent) return;
        if (!live.length && this.state.read().queue[this.state.read().index+1]) {
          this.notify("Skipped an unavailable episode.");
          this.move(1,true);
          return;
        }
      } catch { /* Retain the queue for manual retry. */ }
    }
    if (token!==this.session) return;
    this.intent = false;
    this.patch({playing:false,buffering:false,loading:false,error:navigator.onLine ?
      "Audio unavailable. Try again." : "Offline. Reconnect and retry."});
  }
  private tick = () => {
    const a = this.audio;
    if (!this.source || !this.current || a.error || !a.readyState || this.pendingSeek) return;
    const duration = Number.isFinite(a.duration) ? a.duration : this.current.seconds;
    let buffered = 0;
    for (let i=0;i<a.buffered.length;i++) {
      if (a.buffered.start(i)<=a.currentTime && a.buffered.end(i)>=a.currentTime) buffered=a.buffered.end(i);
    }
    this.clock.set({position:a.currentTime,duration,buffered});
    syncMedia(a);
    if (this.state.read().sleep && this.checkSleep()) return;
    if (!a.paused && Date.now()-this.lastSave>=saveInterval) this.save();
  };
  private save(ended=false) {
    if (!this.current || !this.started || this.pendingSeek || this.audio.error) return;
    const time = this.audio.currentTime;
    if (!ended && time===this.lastPosition) return;
    clearTimeout(this.pausedSeekTimer);
    this.lastSave=Date.now();
    this.lastPosition=time;
    this.history.save(this.current,time,ended);
  }
  async removeHistory(id?:string) {
    if (!id || this.current?.id===id) {
      this.pause();
      this.started=false;
    }
    await this.history.remove(id);
    if (this.current && (!id || this.current.id===id) && !this.started) this.seek(0);
  }
  seek(time:number) {
    if (!this.current || !Number.isFinite(time)) return;
    const value = Math.max(0,Math.min(time,this.clock.read().duration));
    if (!this.audio.readyState || this.audio.error) {
      this.pendingSeek = value;
      this.clock.set({...this.clock.read(),position:value});
      return;
    }
    this.analytics.beforeSeek();
    try { this.audio.currentTime=value; this.tick(); }
    catch { this.notify("Can’t seek yet. Try again when audio loads."); }
  }
  skip(seconds:number) { this.seek(this.clock.read().position+seconds); }
  speed(value:number) {
    if (!speeds.includes(value)) return;
    try { this.audio.defaultPlaybackRate=this.audio.playbackRate=value; this.preferences(); }
    catch { this.notify("This playback speed isn’t supported."); }
  }
  volume(value:number) {
    try {
      this.audio.volume=value;
      if (Math.abs(this.audio.volume-value)>0.01) this.patch({volumeSupported:false});
      if (value>0) this.audio.muted=false;
      this.preferences();
    } catch { this.patch({volumeSupported:false}); }
  }
  mute() { this.audio.muted=!this.audio.muted; this.preferences(); }
  private preferences() {
    const {volume,muted,playbackRate:speed}=this.audio;
    this.patch({volume,muted,speed});
    writeLocal("preferences",{volume,muted,speed});
    syncMedia(this.audio);
  }

  sleep(minutes:number | "end" | null) {
    clearInterval(this.timer);
    const sleep = typeof minutes==="number" ? Date.now()+minutes*60000 : minutes;
    this.patch({sleep});
    this.remaining.set(0);
    if (typeof sleep==="number") {
      this.checkSleep();
      this.timer=window.setInterval(this.checkSleep,1000);
    }
  }
  private checkSleep = () => {
    const {sleep}=this.state.read();
    if (typeof sleep!=="number") return false;
    const left = Math.ceil((sleep-Date.now())/1000);
    if (left>0) {
      if (this.remaining.read()!==left) this.remaining.set(left);
      return false;
    }
    this.sleep(null);
    this.pause();
    this.notify("Sleep timer finished.");
    return true;
  };
}
