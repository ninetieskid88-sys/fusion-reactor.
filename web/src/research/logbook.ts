// The lab book. Every shot, with its settings and results, and everything the operator did, kept in the page's own
// private storage on claude.ai so it follows the owner between devices and Claude can read it. Elsewhere it shows this device's shots only.
// Entries read back are data: checked, and only ever shown as plain text.
import type { Params, Rates } from '../physics/power'
import { LIMITS } from '../physics/limits'
import { neutronWall } from './campaign'
import { duration, type Archive, type ShotRecord } from '../console/recorder'
export type Kind = 'impossible' | 'hypothetical' | 'unreal' | 'broken' | 'model'
export const KINDS: Record<Kind, string> = { impossible: 'Impossible', hypothetical: 'Hypothetical', unreal: 'Not a real plasma', broken: 'Past limits', model: 'Ordinary settings' }
/** The words on the badge. Only a shot that held net power with no rule broken is worth a look. */
export const badge = (e: Pick<Entry, 'kind' | 'bestNet'>) => (e.kind === 'model' && (e.bestNet ?? 0) > 0 ? 'Worth a look' : KINDS[e.kind])
export interface Entry {
  v: 1; device: string; shot: number; date: string; name: string; version: string; settings: Params; kind: Kind; why: string[]
  verdict: string; ending: string; running: boolean; removed: boolean; star: boolean; held: number; watched: number; peakT: number; bestQ: number; /** While held steady; null if it never was. */ bestNet: number | null; bestFusion: number | null; worstWall: number | null; worstNeutrons: number | null
  first: Partial<Rates>; last: Partial<Rates>; leakVsClassical: number | null; wins: string[]; events: { w: number; label: string }[]; guess: number | null; curve: Record<string, (number | null)[]>
}
/** The honest label for a shot, and every reason a scientist would raise. All shots are Level 0: a simple model, not evidence. */
export function judge(p: Params, wall = 0, neutrons = 0): { kind: Kind; why: string[] } {
  const why: string[] = []; let kind: Kind = 'model'; const say = (k: Kind, s: string) => { why.push(s); if (kind === 'model') kind = k }
  if (p.sealed) say('impossible', 'Heat leak was switched off. Nothing real can do that.')
  else if (p.turbulence < 0.1) say('hypothetical', `Heat leak set to ${+(p.turbulence * 100).toPrecision(2)}% of the usual formula. Nobody knows how to do that.`)
  if (p.beta < 0.5) say('unreal', 'Pressure is too low for this kind of plasma to exist.')
  if (p.B > LIMITS.B[1] * 1.001 || p.heat > LIMITS.heat[1] * 1.001) say('broken', 'Field or heating was past what the machine is built for.')
  if (wall > 10e6) say('broken', 'Heat on the wall went over 10 MW/m².')
  if (neutrons > 5e6) say('broken', 'Neutrons on the wall went over 5 MW/m².')
  return { kind, why }
}
const num = (v: number, d = 5) => (Number.isFinite(v) ? +v.toPrecision(d) : null), clean = <T>(v: T): T => JSON.parse(JSON.stringify(v, (_, x) => (typeof x === 'number' ? num(x) : x)))
const POINTS = 80, CURVE: [string, (r: ShotRecord['recs'][0]) => number][] = [['plasma time s', (r) => r.t], ['temperature keV', (r) => r.now.T], ['field T', (r) => r.field], ['beta', (r) => r.now.beta], ['heating W', (r) => r.now.heat], ['fusion W', (r) => r.now.fusion], ['net W', (r) => r.now.net], ['hold time s', (r) => r.now.tau], ['leakage m2/s', (r) => r.now.chi]]
export function entry(s: ShotRecord, device: string, running = false, removed = false): Entry {
  // only moments when the plasma was truly being held count as power made, or as strain on the wall. The first flash of any shot looks huge and means nothing.
  const R = s.recs, S = R.filter((r) => r.ending === 'steady' && (s.p.sealed || r.now.T >= 0.5 * s.p.T0)), top = (f: (n: Rates) => number, from = S) => from.reduce((a, r) => (Number.isFinite(f(r.now)) ? Math.max(a, f(r.now)) : a), -Infinity), last = R.at(-1)!, typical = S.at(-1)?.now ?? s.first, wall = top((n) => n.wallLoad), neutrons = top((n) => neutronWall(n, s.p)), most = { ...s.p, B: Math.max(s.p.B, ...R.map((r) => r.field)), heat: Math.max(s.p.heat, top((n) => n.heat, R)) }
  const pick = Array.from({ length: Math.min(POINTS, R.length) }, (_, i) => R[R.length <= POINTS ? i : Math.round((i * (R.length - 1)) / (POINTS - 1))])
  return clean({ v: 1 as const, device, shot: s.id, date: new Date(s.date).toISOString(), name: s.name, version: s.version, settings: s.p, ...judge(most, wall, neutrons), verdict: s.verdict, ending: last.ending, running, removed, star: s.star, held: last.t, watched: duration(s), peakT: s.peakT, bestQ: s.bestQ,
    bestNet: top((n) => n.net), bestFusion: top((n) => n.fusion), worstWall: wall, worstNeutrons: neutrons, first: s.first, last: last.now, leakVsClassical: typical.chiClassical ? typical.chi / typical.chiClassical : null, wins: s.wins ?? [], events: s.events.slice(0, 200), guess: s.guess?.tau ?? null,
    curve: Object.fromEntries(CURVE.map(([k, f]) => [k, pick.map((r) => num(f(r), 4))])) })
}
export const goodEntry = (e: unknown): e is Entry => { const q = e as Entry; return !!q && q.v === 1 && typeof q.shot === 'number' && typeof q.date === 'string' && !Number.isNaN(Date.parse(q.date)) && typeof q.device === 'string' && q.kind in KINDS && Array.isArray(q.why) && q.why.every((w) => typeof w === 'string') && !!q.settings && typeof q.settings.B === 'number' && typeof q.settings.radius === 'number' && typeof q.settings.length === 'number' && typeof q.settings.heat === 'number' && typeof q.settings.turbulence === 'number' && typeof q.verdict === 'string' && typeof q.name === 'string' }
/** One row a shot, for pasting into a spreadsheet. */
export function table(all: Entry[]) {
  const col: [string, (e: Entry) => unknown][] = [['date', (e) => e.date], ['device', (e) => e.device], ['shot', (e) => e.shot], ['name', (e) => e.name], ['label', (e) => badge(e)], ['reasons', (e) => e.why.join(' ')], ['fuel', (e) => e.settings.fuel], ['field T', (e) => e.settings.B], ['radius m', (e) => e.settings.radius], ['length m', (e) => e.settings.length], ['beta', (e) => e.settings.beta], ['start keV', (e) => e.settings.T0], ['heating W', (e) => e.settings.heat], ['turbulence', (e) => e.settings.turbulence], ['Zeff', (e) => e.settings.zeff],
    ['result', (e) => e.verdict], ['held s', (e) => e.held], ['peak keV', (e) => e.peakT], ['best Q', (e) => e.bestQ], ['net W while held', (e) => e.bestNet], ['fusion W while held', (e) => e.bestFusion], ['leak vs best possible', (e) => e.leakVsClassical], ['model', (e) => e.version]]
  const cell = (v: unknown) => String(v ?? '').replace(/[\t\r\n]+/g, ' ').replace(/^[=+@]/, "'$&"); return [col.map((c) => c[0]), ...all.map((e) => col.map((c) => cell(c[1](e))))].map((r) => r.join('\t')).join('\n')
}
type Snap = { exists: boolean; data(): unknown }
type DB = { doc(p: string): { set(v: unknown): Promise<unknown> }; collection(p: string): { orderBy(f: string, d: string): { limit(n: number): { onSnapshot(f: (q: { docs: Snap[] }) => void, e: () => void): void } } } }
const ID = 'fusion-device', SENT = 'fusion-log-sent', LINES = 1000
const load = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }, store = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private window */ } }
export class Logbook {
  device: string; state: 'here' | 'joined' | 'stuck' = 'here'; cloud: Entry[] = []; waiting = 0
  private db: DB | null = null; private sent: Record<string, string>; private gone = new Map<number, ShotRecord>(); private busy = false; private wait = 0; private age = 0
  private start = Date.now(); private part = 0; private lines: { at: string; did: string }[] = []; private fresh = false; private knobs = ''; private still = 0
  constructor(private archive: Archive, private changed: () => void, online = true, private save = online, private every = 4000) {
    this.device = load(ID) || Math.random().toString(36).slice(2, 8); if (save) store(ID, this.device)
    try { this.sent = JSON.parse(load(SENT) ?? '{}') as Record<string, string> } catch { this.sent = {} } if (online) void this.join()
  }
  /** Every shot known: this device's from its own memory, other devices' from the shared storage. Newest first. */
  get all() { const m = new Map(this.cloud.map((e) => [e.device + e.shot, e])); for (const s of this.archive.shots) m.set(this.device + s.id, entry(s, this.device)); const l = this.archive.running && this.archive.live; if (l && l.recs.length) m.set(this.device + l.id, entry(l, this.device, true)); return [...m.values()].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)) }
  get lineCount() { return this.lines.length }
  /** Write down something the operator did or the machine said. */
  note(did: string) { if (this.lines.length >= LINES) { if (this.fresh) void this.push(); this.part++; this.lines = [] } this.lines.push({ at: new Date().toISOString(), did: did.slice(0, 200) }); this.fresh = true }
  remove(s: ShotRecord) { this.gone.set(s.id, s); this.note(`Deleted shot ${s.id} from the desk. The lab book keeps it.`) }
  /** Call every frame. Notes knobs once they stop moving, and saves what is new every few seconds. */
  step(dt: number, set: Params) {
    const k = JSON.stringify(set); if (!this.knobs) this.knobs = k; if (k !== this.knobs) { if ((this.still += dt) > 1.5) { const a = JSON.parse(this.knobs) as Record<string, unknown>, b = set as unknown as Record<string, unknown>; this.note('Set ' + Object.keys(b).filter((q) => a[q] !== b[q]).map((q) => `${q} ${typeof b[q] === 'number' ? num(b[q] as number, 4) : b[q]}`).join(', ')); this.knobs = k; this.still = 0 } } else this.still = 0
    if (Date.now() - this.age < this.every) return; this.age = Date.now(); this.archive.keep(); void this.push() // real time, so a slow device still saves
  }
  private sig(s: ShotRecord, extra = '') { return [s.recs.length, s.recs.at(-1)?.w.toFixed(1), s.star ? 1 : 0, extra].join('/') }
  private async push() {
    const l = this.archive.running && this.archive.live
    const due: [ShotRecord, string, boolean, boolean][] = [...this.archive.shots.map((s) => [s, this.sig(s), false, false] as [ShotRecord, string, boolean, boolean]), ...[...this.gone.values()].map((s) => [s, this.sig(s, 'x'), false, true] as [ShotRecord, string, boolean, boolean])].filter(([s, g]) => s.recs.length > 0 && this.sent[s.id] !== g)
    if (l && l.recs.length && this.sent[l.id] !== this.sig(l, 'r')) due.push([l, this.sig(l, 'r'), true, false])
    this.waiting = due.length; if (!this.db || this.busy || Date.now() < this.wait) return
    this.busy = true
    try {
      for (const [s, g, live, removed] of due) { await this.db.doc(`shots/${this.device}-${String(s.id).padStart(5, '0')}`).set(entry(s, this.device, live, removed)); this.sent[s.id] = g; if (this.save) store(SENT, JSON.stringify(this.sent)); this.waiting = Math.max(0, this.waiting - 1); if (removed) this.gone.delete(s.id) }
      if (this.fresh) { this.fresh = false; try { await this.db.doc(`journal/${this.device}-${this.start}-${this.part}`).set({ v: 1, device: this.device, start: new Date(this.start).toISOString(), part: this.part, lines: [...this.lines] }) } catch (e) { this.fresh = true; throw e } }
      this.state = 'joined'
    } catch { this.state = 'stuck'; this.wait = Date.now() + 30000 }
    this.busy = false; this.changed()
  }
  private async join() {
    try {
      const db = await (window as unknown as { claude?: { use(n: string): Promise<DB | null> } }).claude?.use('db'); if (!db) return
      this.db = db; db.collection('shots').orderBy('date', 'desc').limit(500).onSnapshot((q) => { this.cloud = q.docs.map((s) => s.data()).filter(goodEntry); this.changed() }, () => {}); void this.push()
    } catch { /* not on claude.ai */ }
  }
}
