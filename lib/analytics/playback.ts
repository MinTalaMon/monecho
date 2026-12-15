import { InputError } from "../input-error";

export type Sample = {
  sequence:number; kind:"start"|"resume"|"pause"|"progress"|"seek"|"buffer"|"rate"|"end";
  position:number; elapsed:number; rate:number;
};
export type State = {
  sequence:number; position:number; elapsed:number; rate:number; running:boolean;
  active:number; duration:number; coverage:[number,number][]; segments:number;
  qualified:boolean; completed:boolean; ended:boolean;
};
function invalid():never { throw new InputError("Invalid playback transition.",422); }

// Half-open media intervals. Replaying a section adds time but never increases its coverage.
function cover(state:State, start:number, end:number) {
  const ranges:[number,number][]=[];
  state.coverage.push([start,end]);
  for(const range of state.coverage.sort((a,b)=>a[0]-b[0])) {
    const last=ranges.at(-1);
    if(last && range[0]<=last[1]) last[1]=Math.max(last[1],range[1]);
    else ranges.push(range);
  }
  if(ranges.length>1000) invalid();
  state.coverage=ranges;
  for(let i=0;i<10;i++)
    if(start*10<(i+1)*state.duration && end*10>i*state.duration) state.segments|=1<<i;
}

export function advance(state:State, event:Sample, serverAge:number) {
  const {kind,sequence,position,elapsed,rate}=event;
  if(sequence!==state.sequence+1 || state.ended) throw new InputError("Unexpected event sequence.",409);
  if(position<0 || position>state.duration || elapsed<state.elapsed || elapsed>serverAge+1500 ||
    (kind==="start")!==(sequence===1) || (kind==="start" && elapsed!==0)) invalid();
  const delta=position-state.position;
  const interval=elapsed-state.elapsed;
  let accepted=0;
  if(state.running && kind!=="seek") {
    if(kind==="resume" || delta<0 || delta>interval*state.rate+350) invalid();
    // Never credit an unexplained jump, even inside the media clock tolerance.
    accepted=Math.min(interval,Math.round(delta/state.rate));
    if(accepted>0) cover(state,state.position,Math.min(position,state.position+Math.round(accepted*state.rate)));
  } else if(!state.running && kind!=="start" && kind!=="seek" && position!==state.position) invalid();
  if(kind==="progress" && !state.running) invalid();
  state.active+=accepted;
  const covered=state.coverage.reduce((n,[a,b])=>n+b-a,0);
  state.qualified ||= state.duration<30000 ? covered*10>=state.duration*9 : state.active>=30000;
  state.completed ||= state.qualified && covered*100>=state.duration*95;
  state.ended=kind==="end";
  state.running=kind==="start" || kind==="resume" ||
    (state.running && (kind==="progress" || kind==="rate"));
  Object.assign(state,{position,elapsed,rate,sequence});
  return accepted;
}
