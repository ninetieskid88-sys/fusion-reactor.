// Shot history. Every shot is recorded, kept in this browser (IndexedDB) and can be replayed through the whole room.
import type { IonSetup } from '../physics/ions'
import type { Guess } from '../research/learn'
import type { Ending, Params, Rates, Verdict } from '../physics/power'
/** One recorded moment. `w` = operator's clock in seconds since the shot started, `t` = plasma time. */
export interface Rec { w: number; t: number; now: Rates; field: number; slow: number; ending: Ending }
export type IonSample = { w: number; set: Omit<IonSetup, 'count'> }
export interface ShotRecord { id: number; date: number; name: string; p: Params; first: Rates; n: number; recs: Rec[]; samples: IonSample[]; events: { w: number; label: string }[]; verdict: Verdict; peakT: number; bestQ: number; star: boolean; version: string; wins?: string[]; guess?: Guess | null }
export const VERSION = '0.3.0', KEEP = 2400, ION_STEPS_PER_SECOND = 60

export const duration = (s: ShotRecord) => s.recs.at(-1)?.w ?? 0
/** Is the plasma truly being held at this moment, still hot? Anything else is a flash that means nothing. */
export const isHeld = (s: ShotRecord, r: Rec) => r.ending === 'steady' && (!!s.p.sealed || r.now.T >= 0.5 * s.p.T0)
/** Net electricity in words. A dying plasma can show more out than in for an instant, most of all when the heaters go off: that is coasting. */
export const netIs = (s: ShotRecord, r: Rec): 'gain' | 'coasting' | 'loss' => (r.now.net <= 0 ? 'loss' : isHeld(s, r) ? 'gain' : 'coasting')
/** Best Q while held, or null if the plasma never was. */
export const heldQ = (s: ShotRecord) => s.recs.reduce<number | null>((a, r) => (isHeld(s, r) ? Math.max(a ?? 0, r.now.Q) : a), null)
/** Last recorded moment at or before w. */
export function indexAt(s: ShotRecord, w: number) { let lo = 0, hi = s.recs.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s.recs[m].w <= w + 1e-9) lo = m; else hi = m - 1 } return lo }
/** Which ion sample was running at w, and how many steps it had taken. The same answer live and in replay. */
export function ionsAt(s: ShotRecord, w: number) { let k = 0; while (k + 1 < s.samples.length && s.samples[k + 1].w <= w + 1e-9) k++; const a = s.samples[k]; return a ? { set: a.set, steps: Math.max(1, Math.floor((w - a.w) * ION_STEPS_PER_SECOND)) } : null }
export function append(s: ShotRecord, r: Rec) { s.recs.push(r); if (s.recs.length > KEEP) s.recs = s.recs.filter((_, i) => i % 2 === 0 || i > KEEP * 0.75) }

export interface View { live: boolean; shot: ShotRecord | null; r: Rec | null; w: number; plasma: boolean }
const SPEEDS = [0.1, 0.25, 0.5, 1, 2, 5, 10]
export class Archive {
  shots: ShotRecord[] = []; live: ShotRecord | null = null; running = false
  picked: ShotRecord | null = null; pos = 0; playing = false; speed = 1; saved = true
  private db: Promise<IDBDatabase | null>
  constructor(onload: () => void, persist = true) {
    this.db = !persist || typeof indexedDB === 'undefined' ? Promise.resolve(null) : new Promise((ok) => { try { const q = indexedDB.open('fusion-control-room', 1); q.onupgradeneeded = () => q.result.createObjectStore('shots', { keyPath: 'id' }); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null) } catch { ok(null) } })
    void this.db.then((db) => { if (!db) { this.saved = !persist; return } const q = db.transaction('shots').objectStore('shots').getAll(); q.onsuccess = () => { const mine = new Set(this.shots.map((s) => s.id)); this.shots = [...(q.result as ShotRecord[]).filter((s) => !mine.has(s.id)), ...this.shots].sort((a, b) => a.id - b.id); onload() } })
  }
  get nextId() { return Math.max(0, ...this.shots.map((s) => s.id), this.live?.id ?? 0) + 1 }
  private async write(f: (s: IDBObjectStore) => void) { const db = await this.db; if (!db) { this.saved = false; return } try { const t = db.transaction('shots', 'readwrite'); f(t.objectStore('shots')); t.onerror = t.onabort = () => (this.saved = false) } catch { this.saved = false } }
  begin(s: ShotRecord) { this.live = s; this.running = true; this.picked = null }
  finish() { if (!this.live) return; this.running = false; this.shots.push(this.live); const s = this.live; void this.write((o) => o.put(s)); if (!this.picked) { this.picked = s; this.pos = duration(s); this.playing = false; this.speed = 1 } }
  /** Save the shot in progress too, so closing the page does not lose it. */
  keep() { const s = this.live; if (this.running && s?.recs.length) void this.write((o) => o.put(s)) }
  onremove?: (s: ShotRecord) => void
  star() { const s = this.picked; if (s) { s.star = !s.star; void this.write((o) => o.put(s)) } }
  remove() { const s = this.picked; if (!s) return; const i = this.shots.indexOf(s); this.shots.splice(i, 1); void this.write((o) => o.delete(s.id)); this.onremove?.(s); const n = this.shots[Math.min(i, this.shots.length - 1)]; if (n) this.pick(n); else this.picked = null }
  pick(s: ShotRecord) { this.picked = s; this.pos = 0; this.playing = true; this.speed = 1 }
  goLive() { if (this.running) this.picked = null }
  toggle() { const s = this.picked; if (!s) return; if (!this.playing && this.pos >= duration(s) - 1e-6 && this.speed > 0) this.pos = 0; this.playing = !this.playing; if (this.speed < 0) this.speed = 1 }
  /** Fast forward or slow down one notch; rewind runs backwards. */
  faster(d: 1 | -1) { const a = Math.abs(this.speed), i = SPEEDS.indexOf(a); this.speed = SPEEDS[Math.min(6, Math.max(0, i + d))]; if (d > 0 && this.picked && this.pos >= duration(this.picked) - 1e-6) this.pos = 0; this.playing = true }
  rewind() { this.speed = this.speed < 0 ? Math.max(-10, this.speed === -1 ? -2 : this.speed === -2 ? -5 : -10) : -1; this.playing = true }
  seek(f: number) { if (this.picked) { this.pos = Math.min(1, Math.max(0, f)) * duration(this.picked); this.playing = false } }
  frame(d: number) { const s = this.picked; if (!s) return; this.playing = false; const i = Math.min(s.recs.length - 1, Math.max(0, indexAt(s, this.pos) + d)); this.pos = s.recs[i].w }
  step(dt: number) { const s = this.picked; if (!s || !this.playing) return; this.pos += dt * this.speed; const d = duration(s); if (this.pos >= d) { this.pos = d; this.playing = false } if (this.pos <= 0 && this.speed < 0) { this.pos = 0; this.playing = false; this.speed = 1 } }
  /** What the room should show right now. */
  view(liveClock: number): View {
    const s = this.picked ?? this.live; if (!s || !s.recs.length) return { live: !this.picked, shot: null, r: null, w: 0, plasma: false }
    if (this.picked) { const r = s.recs[indexAt(s, this.pos)]; return { live: false, shot: s, r, w: this.pos, plasma: this.pos < duration(s) - 1e-6 } }
    return { live: true, shot: s, r: s.recs.at(-1)!, w: Math.max(liveClock, 0), plasma: this.running }
  }
}
