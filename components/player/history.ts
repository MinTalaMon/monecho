import { guestLimit, progressAt, type Progress, type Entry, type Track } from "@/lib/listening";

// Keep timeupdate notifications separate from queue, transport and history changes.
export class Snapshot<T> {
  private listeners = new Set<() => void>();
  private value: T;
  readonly initial:()=>T;
  constructor(initial: T) { this.value = initial; this.initial=()=>initial; }
  read = () => this.value;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  set(value: T) {
    this.value = value;
    this.listeners.forEach(listener => listener());
  }
}

export function readLocal(key: string) {
  try { return JSON.parse(localStorage.getItem("monecho:" + key) ?? "null"); }
  catch { return null; }
}
export function writeLocal(key: string, value: unknown) {
  try { localStorage.setItem("monecho:" + key, JSON.stringify(value)); return true; }
  catch { return false; }
}

export function validId(id: unknown): id is string {
  return typeof id === "string" && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id);
}

type Saved = Progress & { id:string; duration:number };
type Page = { items:Entry[]; more:boolean; now:number };
const path = "/api/listening-history";

export class ListenerHistory {
  readonly changes = new Snapshot(0);
  readonly warning = new Snapshot("");
  readonly progress = new Snapshot(new Map<string,Saved>());
  private scope: string;
  private offset = 0;
  private stamp = 0;
  private pending = new Map<string,Saved>();
  private requested = new Set<string>();
  private batch = new Set<string>();
  private generation = 0;

  constructor(scope:string) { this.scope = scope; }
  get guest() { return this.scope === "guest"; }

  init() {
    if (!this.guest) return;
    const rows = readLocal("guest-history");
    if (!Array.isArray(rows)) return;
    const map = new Map<string,Saved>();
    for (const row of rows.slice(0,guestLimit)) {
      if (validId(row?.id) && Number.isFinite(row.at) && Number.isFinite(row.position) &&
        Number.isFinite(row.duration) && row.position >= 0 && row.position <= row.duration &&
        typeof row.completed === "boolean") map.set(row.id,row);
    }
    this.progress.set(map);
    this.refresh();
  }

  private async request(url:string, options:RequestInit = {}) {
    const start = Date.now();
    const response = await fetch(url, { signal:AbortSignal.timeout(8000), ...options, cache:"no-store", headers:{
      "x-listener":this.scope, ...(options.body ? {"Content-Type":"application/json"} : {}),
    }});
    if (!response.ok) throw new Error("History request failed.");
    const data = await response.json();
    if (Number.isFinite(data.now)) this.offset = data.now - Math.round((start + Date.now())/2);
    return data;
  }

  // One batched lookup for visible track controls, including those outside the latest history page.
  observe(id:string) {
    if (this.guest || this.requested.has(id)) return;
    this.requested.add(id);
    this.batch.add(id);
    if (this.batch.size !== 1) return;
    queueMicrotask(() => {
      const ids = [...this.batch];
      this.batch.clear();
      void this.lookup(ids).catch(() => {
        for (const key of ids) this.requested.delete(key);
      });
    });
  }

  private merge(items:Entry[], generation:number) {
    if (this.guest || generation !== this.generation) return;
    const map = new Map(this.progress.read());
    for (const item of items) {
      const p = item.progress;
      if (p && (map.get(item.id)?.at ?? 0) < p.at)
        map.set(item.id,{id:item.id,duration:item.seconds,...p});
    }
    this.progress.set(map);
  }

  async lookup(ids:string[]):Promise<Entry[]> {
    if (!ids.length) return [];
    const generation = this.generation;
    const result:Page = await this.request("/api/episodes/lookup",{method:"POST",body:JSON.stringify(ids)});
    this.merge(result.items,generation);
    return result.items;
  }

  async page(page:number, unfinished:boolean) {
    if (!this.guest) {
      const generation = this.generation;
      const data:Page = await this.request(path + "?page=" + page + (unfinished ? "&unfinished=1" : ""));
      this.merge(data.items,generation);
      return data;
    }
    const records = [...this.progress.read().values()].sort((a,b)=>b.at-a.at)
      .filter(x=>!unfinished || (!x.completed && x.position>0));
    const items = await this.lookup(records.map(x=>x.id));
    const visible = records.flatMap(progress => {
      const item = items.find(i=>i.id===progress.id && i.seconds===progress.duration);
      return item ? [{...item,progress}] : [];
    });
    return { items:visible.slice((page-1)*10,page*10), more:visible.length>page*10 };
  }

  private refresh() { this.changes.set(this.changes.read()+1); }
  private persist(map:Map<string,Saved>) {
    const rows = [...map.values()].sort((a,b)=>b.at-a.at).slice(0,guestLimit);
    if (!writeLocal("guest-history",rows)) this.warning.set("Browser storage unavailable. Progress lasts for this visit.");
    this.progress.set(new Map(rows.map(p=>[p.id,p])));
    this.refresh();
  }

  save(track:Track, seconds:number, ended=false) {
    const map = new Map(this.progress.read());
    const previous = map.get(track.id);
    if (!ended && !seconds && !previous) return;
    this.stamp = Math.max(Date.now()+this.offset,this.stamp+1);
    const result = progressAt(seconds,track.seconds,ended,this.stamp);
    const saved = { ...result,id:track.id,duration:track.seconds };
    map.set(track.id,saved);
    if (this.guest) { this.persist(map); return; }
    this.progress.set(map);
    this.pending.set(track.id,saved);
    void this.send(saved);
  }

  private async send(p:Saved) {
    try {
      const data = await this.request(path+"/"+p.id,{method:"PUT",keepalive:true,
        body:JSON.stringify({position:p.position,at:p.at,ended:p.position===p.duration})});
      if (this.pending.get(p.id)!==p) return;
      this.pending.delete(p.id);
      if (!this.pending.size) this.warning.set("");
      if (!data.saved) {
        const map = new Map(this.progress.read());
        map.delete(p.id);
        this.progress.set(map);
        await this.lookup([p.id]);
      }
      this.refresh();
    } catch {
      if (this.pending.get(p.id)===p) this.warning.set("Couldn’t sync progress. Retry when online.");
    }
  }
  retry = () => { for (const item of this.pending.values()) void this.send(item); };

  async remove(id?:string) {
    if (!this.guest) await this.request(path+(id ? "/"+id : ""),{method:"DELETE"});
    this.generation++;
    const map = new Map(this.progress.read());
    if (id) { map.delete(id); this.pending.delete(id); }
    else { map.clear(); this.pending.clear(); }
    if (!this.pending.size) this.warning.set("");
    if (this.guest) { this.persist(map); return; }
    this.progress.set(map);
    this.refresh();
  }
}
