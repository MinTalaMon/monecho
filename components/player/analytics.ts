import type { Sample } from "@/lib/analytics/playback";
import type { Track } from "@/lib/listening";
import { readLocal,writeLocal,validId,Snapshot } from "./history";

type Session = {
  session:string; episode:string; guest?:string; start:number; last:number; position:number;
  running:boolean; sequence:number; pending:Sample[]; sending:boolean; failed:boolean;
};

function permitted() {
  return typeof globalThis.crypto?.randomUUID==="function" && process.env.NEXT_PUBLIC_GUEST_ANALYTICS!=="off" && navigator.doNotTrack!=="1" &&
    !(navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl;
}

export class PlaybackAnalytics {
  readonly consent=new Snapshot<boolean|null>(null);
  private current?:Session;
  private audio!:HTMLAudioElement;
  private track!:()=>Track|undefined;
  constructor(private scope:string) {}

  attach(audio:HTMLAudioElement, track:()=>Track|undefined, signal:AbortSignal) {
    this.audio=audio;
    this.track=track;
    const sync=()=>{
      if(this.scope!=="guest") return;
      const key=readLocal("guest-analytics");
      this.consent.set(permitted()?validId(key):null);
      if(this.current && (key!==this.current.guest || !permitted())) this.current=undefined;
    };
    sync();
    window.addEventListener("storage",sync,{signal});
    const on=(name:string,fn:()=>void)=>audio.addEventListener(name,fn,{signal});
    on("pause",()=>{ if(audio.paused && !audio.ended) this.emit("pause"); });
    on("waiting",()=>this.emit("buffer"));
    on("error",()=>this.emit("buffer"));
    on("seeking",()=>this.emit("seek"));
    on("seeked",()=>{ if(!audio.paused && audio.readyState>=3) this.playing(); });
    on("ratechange",()=>this.emit("rate"));
    on("timeupdate",()=>{
      if(this.current?.running && performance.now()-this.current.last>=15000) this.emit("progress");
    });
    document.addEventListener("visibilitychange",()=>{ if(document.hidden) this.emit("progress"); },{signal});
    window.addEventListener("pagehide",()=>this.emit("progress"),{signal});
    signal.addEventListener("abort",()=>this.end(),{once:true});
  }

  optIn(enabled:boolean) {
    if(this.scope!=="guest" || !permitted()) return;
    this.current=undefined;
    const saved=writeLocal("guest-analytics",enabled?crypto.randomUUID():null);
    this.consent.set(saved && enabled);
    if(enabled && saved && !this.audio.paused && this.audio.readyState>=3) this.playing();
  }

  playing() {
    const track=this.track();
    if(!track || this.audio.seeking || !globalThis.crypto?.randomUUID) return;
    if(this.current && performance.now()-this.current.start>=86400000) this.current=undefined;
    if(!this.current) {
      const guest=this.scope==="guest"?readLocal("guest-analytics"):undefined;
      if(this.scope==="guest" && (!permitted() || !validId(guest))) return;
      this.current={session:crypto.randomUUID(),episode:track.id,guest,start:performance.now(),
        last:0,position:0,running:false,sequence:0,pending:[],sending:false,failed:false};
      this.emit("start");
    } else if(!this.current.running) this.emit("resume");
  }

  beforeSeek() { this.emit("progress"); }
  end() { this.emit("end");this.current=undefined; }

  private emit(kind:Sample["kind"]) {
    const s=this.current;
    const track=this.track();
    if(!s || s.failed || !track || s.episode!==track.id || (this.audio.seeking && kind!=="seek")) return;
    if(s.guest && (!permitted() || readLocal("guest-analytics")!==s.guest)) { this.current=undefined;return; }
    if(!s.running && ["pause","buffer","progress","rate"].includes(kind)) return;
    const now=performance.now();
    const position=Math.max(0,Math.round(Math.min(track.seconds,this.audio.currentTime)*1000));
    const push=(type:Sample["kind"])=>s.pending.push({kind:type,sequence:++s.sequence,
      elapsed:type==="start"?0:Math.round(now-s.start),position,rate:this.audio.playbackRate});
    if(!s.running && kind!=="start" && kind!=="seek" && s.position!==position) push("seek");
    push(kind);
    s.running=["start","resume","progress","rate"].includes(kind);
    s.position=position;
    s.last=now;
    if(s.pending.length>48) {s.failed=true;return;}
    queueMicrotask(()=>void this.send(s));
  }

  private async send(s:Session) {
    if(s.sending || s.failed || !s.pending.length) return;
    s.sending=true;
    const events=s.pending.splice(0,24);
    const body=JSON.stringify({episode:s.episode,session:s.session,events});
    for(let i=0;i<2;i++) {
      if(s.guest && (readLocal("guest-analytics")!==s.guest || !permitted())) break;
      try {
        const response=await fetch("/api/analytics/events",{method:"POST",keepalive:true,body,
          signal:AbortSignal.timeout(8000),headers:{"Content-Type":"application/json","x-listener":this.scope,
            ...(s.guest?{"x-guest-consent":s.guest}:{})}});
        if(response.ok) {s.sending=false;void this.send(s);return;}
        if(response.status<500) break;
      } catch { /* Retry once with the same sequence numbers, independently of history. */ }
    }
    s.failed=true;
  }
}
