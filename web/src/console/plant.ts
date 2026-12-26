// The machine behind the panel: switches, interlocks, field ramp, shots, alarms.
// tag: simplified. Switches act at once and the magnet follows its knob in slowed time.
import { PRESETS, rates, formationDensity, type Params } from '../physics/power'
import { LIMITS, fromDial, toDial, type Knob } from '../physics/limits'
export { LIMITS, fromDial, toDial, type Knob }
import SimWorker from '../physics/sim.worker?worker&inline'
import type { Ask, Reply, Snap } from '../physics/sim.worker'
import { expect, learn, nextIdea, type Guess } from '../research/learn'
import type { RealRecord } from '../research/records'
import { VERSION, append, type Archive, type ShotRecord } from './recorder'
export type Switch = 'pumps' | 'cryo' | 'bank' | 'gas' | 'heaters'
export type Alarm = 'leak' | 'xray' | 'beta' | 'wall' | 'out' | 'lock' | 'hypo' | 'net'
const sig = (v: number) => (v >= 99.95 ? v.toFixed(0) : v >= 9.995 ? v.toFixed(1) : v.toFixed(2))
export function power(w: number): [string, string] { const a = Math.abs(w), [k, u] = a >= 999.5e9 ? [1e12, 'TW'] : a >= 999.5e6 ? [1e9, 'GW'] : a >= 999.5e3 ? [1e6, 'MW'] : a >= 999.5 ? [1e3, 'kW'] : [1, 'W']; return [(w < 0 ? '−' : '') + sig(a / (k as number)), u as string] }
export function time(s: number): [string, string] { return !Number.isFinite(s) ? ['∞', ''] : s >= 0.9995 ? [sig(s), 's'] : s >= 0.9995e-3 ? [sig(s * 1e3), 'ms'] : s >= 0.9995e-6 ? [sig(s * 1e6), 'µs'] : [sig(s * 1e9), 'ns'] }
export const showKnob = (k: Knob, v: number) => k === 'B' ? `${v.toFixed(1)} T` : k === 'radius' ? `${sig(v * 100)} cm` : k === 'heat' ? power(v).join(' ') : k === 'length' ? `${v.toFixed(2)} m` : k === 'T0' ? `${sig(v)} keV` : v.toFixed(2)
export const slowed = (x: number) => (x < 0.95 ? `sped up ${Math.round(1 / x).toLocaleString('en')} x` : x < 1.05 ? 'real time' : x >= 9.95e8 ? `slowed ${(x / 1e9).toFixed(1)} billion x` : x >= 9.95e5 ? `slowed ${sig(x / 1e6)} million x` : `slowed ${Math.round(x).toLocaleString('en')} x`)
const LIVE: Knob[] = ['B', 'heat']

export class Plant {
  set: Params = { ...PRESETS[0].p }; preset = 0; sw: Record<Switch, boolean> = { pumps: false, cryo: false, bank: false, gas: false, heaters: false }
  field = 0; shot: Snap | null = null; running = false; clock = 0; expected: Snap | null = null; note = ''
  lit = new Map<Alarm, 'new' | 'seen'>(); onstart?: () => void; onend?: (s: Snap) => void; private rec: ShotRecord | null = null; paused = false; boost = 1; idea = ''; private guess: Guess | null = null; private seen = new Set<string>()
  onwin?: (big: boolean) => void; win: { title: string; sub: string } | null = null; records: () => RealRecord[] = () => []
  private worker = new SimWorker(); private busy = false; private wall = 0; private scramming = false; private noteAge = 0
  constructor(private archive: Archive) { this.worker.onmessage = (e: MessageEvent<Reply>) => this.hear(e.data); this.foresee() }
  private ask(a: Ask) { this.worker.postMessage(a) }
  private foresee() { this.expected = null; this.ask({ id: 'preview', p: this.set }) }
  get hypothetical() { return this.set.turbulence < 0.1 }
  say(s: string) { this.note = s; this.noteAge = 4 }
  /** The next thing the operator has to do, or '' when ready to fire. */
  get next() { const s = this.sw; return !s.pumps ? 'Pumps on' : !s.cryo ? 'Cryo on' : !s.bank ? 'Bank on' : Math.abs(this.field / this.set.B - 1) > 0.01 ? 'Field rising' : !s.gas ? 'Gas on' : '' }
  change(k: Knob, v: number) {
    if (this.running && !LIVE.includes(k)) { this.say('Locked in shot'); return }
    const [a, b] = LIMITS[k]; this.set = { ...this.set, [k]: Math.min(b, Math.max(a, v)) }; this.preset = -1; if (!this.running) { this.idea = ''; this.foresee() }
  }
  fuel(d: number) { if (this.running) { this.say('Locked in shot'); return } const F = ['D-T', 'D-D', 'D-He3'] as const; this.set = { ...this.set, fuel: F[(F.indexOf(this.set.fuel) + d + 3) % 3] }; this.preset = -1; this.foresee() }
  /** Load the most useful next shot, worked out from every past experiment. */
  suggest() { if (this.running) { this.say('Locked in shot'); return } const { p, why } = nextIdea(this.archive.shots, this.set); this.set = { ...p }; this.preset = -1; this.idea = why; this.foresee(); this.say('Next shot set') }
  /** What past shots say the hold time will be, before firing. */
  foretell(p = this.set): Guess | null { const same = this.archive.shots.filter((s) => s.p.fuel === p.fuel), l = learn(same); return l ? { tau: expect(l, p).tau, from: l.shots } : null }
  pause() { if (this.running) this.paused = !this.paused }
  faster(d: 1 | -1) { if (this.shot?.ending !== 'steady') { this.say('Not steady yet'); return } this.boost = Math.min(10000, Math.max(1, d > 0 ? this.boost * 10 : this.boost / 10)); this.paused = false }
  clone(p: Params, name: string) { if (this.running) { this.say('Locked in shot'); return } this.idea = ''; this.set = { ...p }; this.preset = PRESETS.findIndex((q) => q.name === name && JSON.stringify(q.p) === JSON.stringify(p)); this.foresee(); this.say('Settings loaded') }
  load(i: number) { if (this.running) { this.say('Locked in shot'); return } this.set = { ...PRESETS[i].p }; this.preset = i; this.idea = ''; this.foresee() }
  toggle(s: Switch) {
    const on = (this.sw[s] = !this.sw[s])
    if (!on && s === 'cryo') this.sw.bank = false // warm magnets cannot hold field
    if (!on && s === 'pumps' && this.running) { this.say('Vacuum lost'); this.scram() }
    if (on && s === 'bank' && !this.sw.cryo) { this.sw.bank = false; this.refuse('Cryo on first') }
    if (on && s === 'gas' && !this.sw.pumps) { this.sw.gas = false; this.refuse('Pumps on first') }
  }
  private refuse(why: string) { this.lit.set('lock', 'new'); this.say(why) }
  /** Everything off, so a start-up can be shown from the beginning. */
  standDown() { if (!this.running) { this.sw = { pumps: false, cryo: false, bank: false, gas: false, heaters: false }; this.field = 0 } }
  quickStart() { this.sw = { pumps: true, cryo: true, bank: true, gas: true, heaters: true }; this.field = this.set.B; this.lit.delete('lock') }
  fire() {
    if (this.running) { this.say('Shot running'); return }
    if (this.next) { this.refuse(this.next + ' first'); return }
    this.lit.clear(); this.scramming = false; this.wall = 0; this.clock = 0; this.rec = null; this.running = true; this.busy = true; this.paused = false; this.boost = 1; this.win = null; this.idea = ''; this.seen.clear(); this.guess = this.foretell({ ...this.set })
    this.ask({ id: 'start', p: { ...this.set, heat: this.sw.heaters ? this.set.heat : 0 } })
  }
  scram() { this.sw.heaters = false; this.paused = false; if (this.running) this.scramming = true; else this.sw.bank = false }
  ack() { for (const k of this.lit.keys()) this.lit.set(k, 'seen'); if (!this.running) this.lit.clear() }
  private hear(r: Reply) {
    if (r.id === 'preview') { this.expected = r.s; return }
    const start = !this.rec, x = r.s; this.busy = false; this.shot = x
    const ion = (keV: number, seed: number) => ({ w: this.clock, set: { seed, radius: x.p.radius, halfLength: x.p.length / 2, B0: x.p.B, keV, mass: x.p.fuel === 'D-D' ? 2 : 2.5, charge: x.p.fuel === 'D-He3' ? 1.5 : 1 } })
    if (!this.rec) {
      const id = this.archive.nextId
      this.rec = { id, date: Date.now(), name: this.preset >= 0 ? PRESETS[this.preset].name : 'Custom', p: x.p, first: x.first, n: x.n, recs: [], samples: [ion(x.p.T0, id * 1000)], events: [], verdict: x.verdict, peakT: x.peakT, bestQ: x.bestQ, star: false, version: VERSION, wins: [], guess: this.guess }
      this.archive.begin(this.rec)
    }
    const rec = this.rec; append(rec, { w: this.clock, t: x.t, now: x.now, field: this.field, slow: x.slow, ending: x.ending }); rec.verdict = x.verdict; rec.peakT = x.peakT; rec.bestQ = x.bestQ
    // when the plasma has cooled or heated by a quarter, or the field has moved, draw a fresh ion sample at the new conditions
    const last = rec.samples.at(-1)!; if (this.clock - last.w > 1.5 && x.now.T > 0.02 && (Math.abs(x.now.T / last.set.keV - 1) > 0.25 || Math.abs(x.p.B / last.set.B0 - 1) > 0.1)) rec.samples.push(ion(x.now.T, rec.id * 1000 + rec.samples.length))
    if (start) this.onstart?.()
    const n = r.s.now, p = r.s.p, falling = n.dWdt < -0.01 * (n.conduction + n.xray), input = n.heat + n.alpha
    const on: Partial<Record<Alarm, boolean>> = { leak: falling && n.conduction > input && n.conduction > n.xray, xray: falling && n.xray > input && n.xray >= n.conduction, beta: r.s.ending === 'beta', wall: n.wallLoad > 10e6, hypo: p.turbulence < 0.1, net: r.s.ending === 'steady' && n.net > 0 }
    for (const [k, v] of Object.entries(on) as [Alarm, boolean][]) if (v && !this.lit.has(k)) { this.lit.set(k, k === 'net' || k === 'hypo' ? 'seen' : 'new'); if (k !== 'hypo') rec.events.push({ w: this.clock, label: { leak: 'heat leak', xray: 'X-ray loss', beta: 'beta limit', wall: 'wall load over limit', net: 'net power' }[k as 'leak'] }) } else if (!v && k === 'net') this.lit.delete(k)
    if (r.s.ending !== 'steady') this.boost = 1
    this.milestones(r.s, rec)
    const dead = r.s.ending !== 'running' && r.s.ending !== 'steady', faded = r.s.ending === 'steady' && r.s.verdict !== 'net' && r.s.verdict !== 'held'
    if (this.running && (dead || faded)) { this.running = false; this.lit.set('out', 'new'); rec.events.push({ w: this.clock, label: 'plasma out' }); this.archive.finish(); if (this.scramming) { this.sw.bank = false; this.scramming = false } this.onend?.(r.s) }
  }
  /** Each milestone counts once a shot, and only while the plasma is truly being held. */
  private milestones(x: Snap, rec: ShotRecord) {
    if (x.ending !== 'steady' || (x.verdict !== 'net' && x.verdict !== 'held')) return
    const tag = x.p.turbulence < 0.1 ? 'Live model, hypothetical leakage' : 'Live model only, level 0'
    const hit = (id: string, title: string, sub: string, big: boolean) => { if (this.seen.has(id)) return; this.seen.add(id); this.win = { title, sub: `${sub}. ${tag}.` }; rec.wins!.push({ frc: 'FRC record', any: 'Time record', net: 'Net power' }[id]!); rec.events.push({ w: this.clock, label: title.toLowerCase() }); this.boost = 1; this.onwin?.(big) }
    for (const q of this.records()) if (x.t > q.seconds) hit(q.id, q.id === 'frc' ? 'Longest FRC hold' : 'Longest plasma ever', `Held past ${time(q.seconds).join(' ')}, set by ${q.holder}`, q.id === 'any')
    if (x.now.net > 0) hit('net', 'Net power', `${power(x.now.net).join(' ')} more electricity out than in`, true)
  }
  step(dt: number) {
    if ((this.noteAge -= dt) < 0) this.note = ''
    // a SCRAM holds the field until the plasma has cooled, then ramps it down
    const goal = this.sw.bank && this.sw.cryo ? this.set.B : 0, d = goal - this.field, rate = 7 * dt; this.field += Math.sign(d) * Math.min(Math.abs(d), rate)
    if (!this.running || this.paused) return
    this.wall = Math.min(this.wall + dt, 0.25); if (this.rec) this.clock += dt
    if (!this.busy) { this.busy = true; this.ask({ id: 'advance', wall: this.wall, B: this.field, heat: this.sw.heaters ? this.set.heat : 0, scram: this.scramming, boost: this.boost }); this.wall = 0 }
  }
  /** Short state for the readout strip: word, then detail. */
  get status(): [string, string] {
    if (this.note) return [this.note, '']
    if (this.running && this.shot) return this.scramming ? ['SCRAM', 'cooling down'] : this.shot.ending === 'steady' ? ['Steady', 'T+ ' + time(this.shot.t).join(' ')] : ['Burning', 'T+ ' + time(this.shot.t).join(' ')]
    return this.next ? [this.next, 'next step'] : ['Ready', 'press Fire']
  }
}
export function verdictText(s: Pick<Snap, 'verdict' | 'first' | 'now'>): [string, string] {
  const f = s.first, held = time(f.tau).join(' '), need = Number.isFinite(f.tauNeeded) ? time(f.tauNeeded).join(' ') : ''
  switch (s.verdict) {
    case 'fizzle': return ['Heat leak fizzle', need ? `Held heat for ${held}, needed ${need}.` : 'X-ray loss alone beat the heating.']
    case 'radiative': return ['Radiative collapse', 'X-rays carried off more heat than went in.']
    case 'beta': return ['Beta limit', 'Plasma pressure beat the magnetic field.']
    case 'scram': return ['SCRAM', 'You shut it down. Heating off, plasma cooled.']
    case 'net': return ['Net power', `${power(s.now.net).join(' ')} in the live model only.`]
    case 'held': return ['Held, no net power', `Uses ${power(-s.now.net).join(' ')} more than it makes.`]
    default: return ['Burning', '']
  }
}
export const dotWeight = (p: Params, count: number) => (formationDensity(p) * Math.PI * p.radius ** 2 * p.length) / count
export const previewRates = (p: Params) => rates(p.T0, formationDensity(p), p)
