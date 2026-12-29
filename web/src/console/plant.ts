// The machine behind the panel: switches, interlocks, field ramp, shots, alarms.
// tag: simplified. The start-up runs in the real order with the waiting shortened. In a shot the magnet follows its knob in slowed time.
import { PRESETS, rates, formationDensity, type Params } from '../physics/power'
import { LIMITS, type Knob } from '../physics/limits'
export { LIMITS, type Knob }
import SimWorker from '../physics/sim.worker?worker&inline'
import type { Ask, Reply, Snap } from '../physics/sim.worker'
import { expect, learn, nextIdea, type Guess } from '../research/learn'
import type { RealRecord } from '../research/records'
import { COLD_K, GLASS_PA, Wall, blast, gasPush, heliumGas, oxygen, coilStrain, BREACH, MELT_K, kgTNT, magnetEnergy, quenchTemp, rampPast, tearRate, type Risk } from '../physics/hazards'
import { degrees } from '../physics/hot'
import { pascals } from './startup'
import { VERSION, append, type Archive, type ShotRecord } from './recorder'
export type Switch = 'pumps' | 'cryo' | 'bank' | 'gas' | 'heaters'
// With the safety limits off, field and heating go far past what the machine is built for. The learner never uses these.
const OVER: Partial<Record<Knob, number>> = { B: 45, heat: 5e9 }; let unlocked = false
export const range = (k: Knob): [number, number, boolean] => (unlocked && OVER[k] ? [LIMITS[k][0], OVER[k], LIMITS[k][2]] : LIMITS[k])
export const toDial = (k: Knob, v: number) => { const [a, b, l] = range(k); return Math.min(1, Math.max(0, l ? Math.log(v / a) / Math.log(b / a) : (v - a) / (b - a))) }
export const fromDial = (k: Knob, f: number) => { const [a, b, l] = range(k); f = Math.min(1, Math.max(0, f)); return l ? a * (b / a) ** f : a + (b - a) * f }
export type Stage = 'over' | 'safe' | 'strain' | 'final' | 'hot' | 'explode' | 'pumps' | 'cryo' | 'bank' | 'field' | 'ready' | 'warming' | 'saved' | 'quench' | 'melt' | 'clear' | 'scram' | 'sealed' | 'glow' | 'past' | 'ruin' | 'dare' | 'melting' | 'bulge' | 'ten' | 'five'
export interface Emergency { id: 'quench' | 'melt' | 'explode'; title: string; why: string; todo: string; age: number; silenced: boolean; glass: boolean; oxygen: number; air: number }
export type Alarm = 'coil' | 'hot' | 'cold' | 'quench' | 'melt' | 'evac' | 'leak' | 'xray' | 'beta' | 'wall' | 'out' | 'lock' | 'hypo' | 'net'
const sig = (v: number) => (v >= 99.95 ? v.toFixed(0) : v >= 9.995 ? v.toFixed(1) : v.toFixed(2))
export function power(w: number): [string, string] { const a = Math.abs(w), [k, u] = a >= 999.5e9 ? [1e12, 'TW'] : a >= 999.5e6 ? [1e9, 'GW'] : a >= 999.5e3 ? [1e6, 'MW'] : a >= 999.5 ? [1e3, 'kW'] : [1, 'W']; return [(w < 0 ? '−' : '') + sig(a / (k as number)), u as string] }
export function time(s: number): [string, string] { return !Number.isFinite(s) ? ['∞', ''] : s >= 0.9995 ? [sig(s), 's'] : s >= 0.9995e-3 ? [sig(s * 1e3), 'ms'] : s >= 0.9995e-6 ? [sig(s * 1e6), 'µs'] : [sig(s * 1e9), 'ns'] }
export const showKnob = (k: Knob, v: number) => k === 'B' ? `${v.toFixed(1)} T` : k === 'radius' ? `${sig(v * 100)} cm` : k === 'heat' ? power(v).join(' ') : k === 'length' ? `${v.toFixed(2)} m` : k === 'T0' ? `${sig(v)} keV` : v.toFixed(2)
export const slowed = (x: number) => (x < 0.95 ? `sped up ${Math.round(1 / x).toLocaleString('en')} x` : x < 1.05 ? 'real time' : x >= 9.95e8 ? `slowed ${(x / 1e9).toFixed(1)} billion x` : x >= 9.95e5 ? `slowed ${sig(x / 1e6)} million x` : `slowed ${Math.round(x).toLocaleString('en')} x`)
const LIVE: Knob[] = ['B', 'heat'], RISE = 170, DEEP = BREACH / 8 // kelvin a second, and metres melted a second, as you watch
const plain = (p: Params): Params => { const q = { ...p }; delete q.sealed; return q }

export class Plant {
  set: Params = { ...PRESETS[0].p }; preset = 0; sw: Record<Switch, boolean> = { pumps: false, cryo: false, bank: false, gas: false, heaters: false }
  /** Vessel pressure (Pa), magnet temperature (K), power bank and fuel gas (0 to 1). */
  pressure = 1e5; magnetT = 293; charge = 0; gas = 0; auto = false; emergency: Emergency | null = null; hurt = new Wall(); onstage?: (s: Stage) => void; private settled = false; private warned = false; private wasReady = false; private stage = 0; private wallT = 0
  /** Metal giving way: 1 is the end. */
  tear = 0
  /** How hard the machine is being pushed, 0 calm to 1 letting go. Drives every warning you see, hear and feel. */
  get danger() {
    if (this.emergency) return 1
    return Math.max(this.fright, this.dare > 0 ? 0.55 : 0, this.stress, this.eta < 12 ? 1 - this.eta / 40 : 0)
  }
  /** Knobs turned past a limit give you a fright that fades. */
  fright = 0
  /** Seconds left of the "are you sure" after Fire was pressed on a dangerous shot. */
  dare = 0
  /** Heat leak switched off: impossible, for curiosity. */
  leakOff = false
  seal() {
    if (this.running) { this.say('Locked in shot'); return }
    this.leakOff = !this.leakOff; if (this.leakOff) unlocked = true; this.foresee(); this.judge(); if (this.leakOff) this.onstage?.('sealed'); this.say(this.leakOff ? 'Heat leak off' : 'Heat leak on')
  }
  private risk: Risk | null = null; private level = 0; private quiet = 0
  /** What the settings on the knobs would do, 0 fine to 3 wrecks the machine. */
  get peril(): { level: number; title: string; why: string } {
    const s = coilStrain(this.set.B), q = this.running && this.sw.heaters ? this.set.heat / (2 * Math.PI * this.set.radius * this.set.length) : 0, settle = Wall.settles(q), T = Math.max(this.risk?.T ?? 0, settle), deg = (K: number) => `${(Math.round((Math.min(K, 5800) - 273) / 100) * 100).toLocaleString('en')} °C`
    if (s >= 1) return { level: 3, title: `${this.set.B.toFixed(0)} T will tear the magnet apart`, why: 'The steel in the coils gives way at about 35 T.' }
    if (this.running ? settle > MELT_K + 100 : (this.risk?.melted ?? 0) > BREACH / 4) return { level: 3, title: 'This shot will melt the wall', why: 'Tungsten melts at 3,422 °C. This is far more heat than the cooling can carry off.' }
    if (s > 0.7) return { level: 2, title: `${this.set.B.toFixed(0)} T badly strains the coils`, why: `${(s * 100).toFixed(0)}% of what the steel can take. It tears past 90%.` }
    if (!this.running && this.risk?.burst) return { level: 2, title: 'The plasma will break out', why: 'Its pressure will beat the magnetic field. Less heating or more field would hold it.' }
    if (T > 0.8 * MELT_K) return { level: 2, title: `The wall will reach about ${deg(T)}`, why: 'It will glow near white. Tungsten melts at 3,422 °C.' }
    if (this.set.B > LIMITS.B[1] * 1.001) return { level: 1, title: `Past the magnet's 20 T rating`, why: `${(s * 100).toFixed(0)}% of what the steel can take.` }
    if (T > 1500 && this.risk) return { level: 1, title: `The wall will reach about ${deg(T)}`, why: 'Hot enough to glow orange.' }
    return { level: 0, title: '', why: '' }
  }
  private judge() { const l = this.peril.level; if (l > this.level) { this.fright = Math.max(this.fright, [0, 0.42, 0.62, 0.85][l]); if (this.quiet <= 0 || l === 3) { this.onstage?.(l === 3 ? 'ruin' : 'past'); this.quiet = 6 } this.lit.set('lock', 'new') } if (l < this.level) this.fright = Math.min(this.fright, 0.3); this.level = l }
  /** Seconds until something breaks if nobody acts, and what. Infinity when safe. */
  eta = Infinity; doom = ''; private counted = 0; private wasT = 300; private wasBeta = 0; private rise = 0; private swell = 0
  private forecast(dt: number) {
    let eta = Infinity, doom = ''; const n = this.running && !this.scramming ? this.shot?.now : undefined
    if (!this.emergency) {
      if (this.field > 25 || this.tear > 0) { let f = this.field, r = this.tear; const goal = this.sw.bank ? this.set.B : 0; for (let t = 0; t < 45; t += 0.1) { f = f < goal ? Math.min(goal, f + rampPast(f) * 0.1) : goal; r += tearRate(coilStrain(f)) * 0.1; if (r >= 1) { eta = t; doom = 'Magnet tears apart'; break } if (coilStrain(goal) <= 0.9) break } }
      if (this.warming) { const t = (quenchTemp(this.field) - this.magnetT) / 2.2; if (t < eta) { eta = t; doom = 'Magnet quench' } }
      if (n && !this.paused) {
        const k = 1 - Math.exp(-dt * 3); this.rise += ((this.hurt.T - this.wasT) / dt - this.rise) * k; this.swell += ((n.beta - this.wasBeta) / dt - this.swell) * k
        if (Wall.settles(n.wallLoad) > MELT_K && (this.rise > 60 || this.hurt.T >= MELT_K)) { const t = Math.max(0, MELT_K - this.hurt.T) / RISE + Math.max(0, BREACH - this.hurt.melted) / DEEP; if (t < eta) { eta = t; doom = this.hurt.T >= MELT_K ? 'Wall burns through' : 'Wall melts through' } }
        if (n.beta > 0.75 && this.swell > 0.004 && !this.shot!.p.sealed) { const t = (1 - n.beta) / this.swell; if (t < eta && t < 30) { eta = t; doom = 'Plasma breaks out' } }
      }
    }
    this.wasT = this.hurt.T; this.wasBeta = n?.beta ?? 0; this.eta = eta; this.doom = doom
    if (eta > 13) this.counted = 0; else if (eta < 10.5 && eta > 7 && this.counted < 1) { this.counted = 1; this.onstage?.('ten') } else if (eta < 5.8 && this.counted < 2) { this.counted = 2; if (eta > 3.5) this.onstage?.('five') }
  }
  /** The strain on the machine right now. */
  private get stress() {
    const up = (v: number, a: number, b: number) => Math.min(1, Math.max(0, (v - a) / (b - a))), n = this.running ? this.shot?.now : undefined
    return Math.max(up(this.strain, 0.16, 1), this.warming ? up(this.magnetT, 22, quenchTemp(this.field)) : 0, n ? up(this.hurt.heatShare, 0.12, 1) : 0, n && !this.shot?.p.sealed ? 0.8 * up(n.beta, 0.7, 1) : 0, n ? 0.6 * up(n.wallLoad, 5e6, 5e7) : 0)
  }
  get unlocked() { return unlocked } get strain() { return coilStrain(this.field) }
  override() { if (unlocked && this.leakOff) { if (this.running) { this.say('Locked in shot'); return } this.leakOff = false; this.foresee() } unlocked = !unlocked; if (!unlocked) for (const k of ['B', 'heat'] as const) if (this.set[k] > LIMITS[k][1]) this.change(k, LIMITS[k][1]); this.onstage?.(unlocked ? 'over' : 'safe') }
  field = 0; shot: Snap | null = null; running = false; clock = 0; expected: Snap | null = null; note = ''
  lit = new Map<Alarm, 'new' | 'seen'>(); onstart?: () => void; onend?: (s: Snap) => void; private rec: ShotRecord | null = null; paused = false; boost = 1; idea = ''; private guess: Guess | null = null; private seen = new Set<string>()
  onwin?: (big: boolean) => void; win: { title: string; sub: string } | null = null; records: () => RealRecord[] = () => []
  private worker = new SimWorker(); private busy = false; private wall = 0; private scramming = false; private noteAge = 0
  constructor(private archive: Archive) { this.worker.onmessage = (e: MessageEvent<Reply>) => this.hear(e.data); this.foresee() }
  private ask(a: Ask) { this.worker.postMessage(a) }
  private foresee() { this.expected = null; this.risk = null; this.dare = 0; this.ask({ id: 'preview', p: this.plan }) }
  /** The settings as they will be fired. */
  private get plan(): Params { return this.leakOff ? { ...this.set, sealed: true } : this.set }
  get hypothetical() { return (this.set.turbulence < 0.1 && !this.set.best) || this.leakOff }
  say(s: string) { this.note = s; this.noteAge = 4 }
  /** The next thing the operator has to do, or '' when ready to fire. */
  get next() {
    const s = this.sw
    if (!this.auto) { if (!s.pumps) return 'Pumps on'; if (!s.cryo) return 'Cryo on'; if (!s.bank) return 'Bank on'; if (!s.gas) return 'Gas on' }
    return this.magnetT > 25 && this.pressure < (s.cryo ? 1 : 1e-4) ? 'Cooling magnets' : this.pressure > 1e-4 ? 'Pumping down' : this.charge < 1 ? 'Charging bank' : Math.abs(this.field / this.set.B - 1) > 0.01 ? 'Field rising' : this.gas < 1 ? 'Filling gas' : ''
  }
  /** The number behind the step in progress. */
  get progress() { const n = this.next; return n === 'Pumping down' ? pascals(this.pressure) : n === 'Cooling magnets' ? `${this.magnetT.toFixed(0)} K` : n === 'Charging bank' ? `${(this.charge * 100).toFixed(0)}%` : n === 'Field rising' ? `${this.field.toFixed(1)} T` : n === 'Filling gas' ? `${(this.gas * 100).toFixed(0)}%` : 'next step' }
  get warming() { return !this.sw.cryo && this.field > 0.5 && this.magnetT < quenchTemp(this.field) }
  change(k: Knob, v: number) {
    if (this.running && !LIVE.includes(k)) { this.say('Locked in shot'); return }
    const [a, b] = range(k); this.set = { ...this.set, [k]: Math.min(b, Math.max(a, v)) }; this.preset = -1; if (!this.running) { this.idea = ''; this.foresee() } this.judge()
  }
  fuel(d: number) { if (this.running) { this.say('Locked in shot'); return } const F = ['D-T', 'D-D', 'D-He3'] as const; this.set = { ...this.set, fuel: F[(F.indexOf(this.set.fuel) + d + 3) % 3] }; this.preset = -1; this.foresee() }
  /** Load the most useful next shot, worked out from every past experiment. */
  suggest() { if (this.running) { this.say('Locked in shot'); return } const { p, why } = nextIdea(this.archive.shots, this.set); this.set = { ...p }; this.preset = -1; this.idea = why; this.foresee(); this.say('Next shot set') }
  /** What past shots say the hold time will be, before firing. */
  foretell(p = this.set): Guess | null { if (this.leakOff || p.best) return null; const same = this.archive.shots.filter((s) => s.p.fuel === p.fuel), l = learn(same); return l ? { tau: expect(l, p).tau, from: l.shots } : null }
  pause() { if (this.running) this.paused = !this.paused }
  faster(d: 1 | -1) { if (this.shot?.ending !== 'steady') { this.say('Not steady yet'); return } this.boost = Math.min(10000, Math.max(1, d > 0 ? this.boost * 10 : this.boost / 10)); this.paused = false }
  /** Watch one of the automatic experiments: its settings, then the real start-up, then it fires itself. */
  watch(p: Params) { if (this.running && !this.emergency) this.scram(); this.queued = plain(p); this.serve() }
  private queued: Params | null = null; private watching = ''; private hush = 0
  private serve() { // waits for the shot in progress to die down, or an emergency to clear
    const p = this.queued; if (!p || this.running || this.emergency) return
    this.queued = null; this.leakOff = false; this.standDown(); this.set = p; this.preset = -1; this.idea = ''; this.foresee(); this.startUp(); this.watching = JSON.stringify(p); this.hush = 1.5
  }
  clone(p: Params, name: string) { if (this.running) { this.say('Locked in shot'); return } this.idea = ''; this.leakOff = !!p.sealed; this.set = plain(p); this.preset = this.leakOff ? -1 : PRESETS.findIndex((q) => q.name === name && JSON.stringify(q.p) === JSON.stringify(p)); this.foresee(); this.say('Settings loaded') }
  load(i: number) { if (this.running) { this.say('Locked in shot'); return } this.set = { ...PRESETS[i].p }; this.preset = i; this.idea = ''; this.foresee() }
  toggle(s: Switch) {
    const on = (this.sw[s] = !this.sw[s])
    this.auto = this.auto && on
    if (!on && s === 'pumps' && this.running) { this.say('Vacuum lost'); this.scram() }
    if (on && s === 'bank' && !this.sw.cryo) { this.sw.bank = false; this.refuse('Cryo on first') }
    if (on && s === 'gas' && !this.sw.pumps) { this.sw.gas = false; this.refuse('Pumps on first') }
  }
  private refuse(why: string) { this.lit.set('lock', 'new'); this.say(why) }
  /** Everything off, so a start-up can be shown from the beginning. */
  standDown() { if (!this.running) { this.sw = { pumps: false, cryo: false, bank: false, gas: false, heaters: false }; this.field = 0; this.pressure = 1e5; this.magnetT = 293; this.charge = this.gas = this.stage = 0; this.settled = this.wasReady = this.auto = false } }
  /** First press runs the start-up in order. A second press skips the wait. */
  startUp() { if (this.running || !this.next || this.emergency) return; if (this.auto) this.quickStart(); else { this.auto = true; this.stage = 0; this.lit.delete('lock') } }
  quickStart() { this.sw = { pumps: true, cryo: true, bank: true, gas: true, heaters: true }; this.pressure = 1e-6; this.magnetT = COLD_K; this.charge = this.gas = 1; this.field = this.set.B; this.lit.delete('lock') }
  fire(sure = false) {
    if (this.running) { this.say('Shot running'); return }
    if (this.emergency) { this.refuse('Evacuate first'); return }
    if (this.next) { this.refuse(this.next.endsWith(' on') ? this.next + ' first' : this.next); return }
    const risky = this.peril; if (!sure && risky.level >= 2 && this.dare <= 0) { this.dare = 14; this.lit.set('lock', 'new'); this.onstage?.('dare'); this.say('Press Fire again'); return }
    this.dare = 0; this.lit.clear(); this.scramming = false; this.wall = 0; this.clock = 0; this.rec = null; this.running = true; this.busy = true; this.paused = false; this.boost = 1; this.win = null; this.idea = ''; this.seen.clear(); this.guess = this.foretell({ ...this.set }); this.hurt = new Wall(); this.wallT = 0
    this.ask({ id: 'start', p: { ...this.plan, heat: this.sw.heaters ? this.set.heat : 0 } })
  }
  private watched = ''
  scram() { this.watching = ''; this.queued = null; if (this.running ? !this.scramming : this.sw.bank) this.onstage?.('scram'); this.auto = false; this.sw.heaters = false; this.paused = false; if (this.running) this.scramming = true; else this.sw.bank = false }
  ack() { if (this.emergency) this.emergency.silenced = true; // the sirens and lights carry on until it is clear
    for (const k of this.lit.keys()) this.lit.set(k, 'seen'); if (!this.running && !this.emergency) this.lit.clear() }
  private hear(r: Reply) {
    if (r.id === 'preview') { if (this.running) return; this.expected = r.s; this.risk = r.risk; this.judge(); return }
    const start = !this.rec, x = r.s; this.busy = false; this.shot = x
    const ion = (keV: number, seed: number) => ({ w: this.clock, set: { seed, radius: x.p.radius, halfLength: x.p.length / 2, B0: x.p.B, keV: Math.min(keV, 5e4), mass: x.p.fuel === 'D-D' ? 2 : 2.5, charge: x.p.fuel === 'D-He3' ? 1.5 : 1 } })
    if (!this.rec) {
      const id = this.archive.nextId
      this.rec = { id, date: Date.now(), name: this.preset >= 0 ? PRESETS[this.preset].name : JSON.stringify(this.set) === this.watched ? (this.set.best ? 'Most realistic' : 'From auto') : this.set.best ? 'Most realistic' : 'Custom', p: x.p, first: x.first, n: x.n, recs: [], samples: [ion(x.p.T0, id * 1000)], events: [], verdict: x.verdict, peakT: x.peakT, bestQ: x.bestQ, star: false, version: VERSION, wins: [], guess: this.guess }
      this.archive.begin(this.rec)
    }
    const rec = this.rec; append(rec, { w: this.clock, t: x.t, now: x.now, field: this.field, slow: x.slow, ending: x.ending }); rec.verdict = x.verdict; rec.peakT = x.peakT; rec.bestQ = x.bestQ
    // when the plasma has cooled or heated by a quarter, or the field has moved, draw a fresh ion sample at the new conditions
    const last = rec.samples.at(-1)!; if (this.clock - last.w > 1.5 && x.now.T > 0.02 && (Math.abs(x.now.T / last.set.keV - 1) > 0.25 || Math.abs(x.p.B / last.set.B0 - 1) > 0.1)) rec.samples.push(ion(x.now.T, rec.id * 1000 + rec.samples.length))
    if (start) this.onstart?.()
    const n = r.s.now, p = r.s.p, falling = n.dWdt < -0.01 * (n.conduction + n.xray), input = n.heat + n.alpha
    const on: Partial<Record<Alarm, boolean>> = { leak: falling && n.conduction > input && n.conduction > n.xray, xray: falling && n.xray > input && n.xray >= n.conduction, beta: r.s.ending === 'beta', wall: n.wallLoad > 10e6, hypo: p.turbulence < 0.1 || !!p.sealed, net: r.s.ending === 'steady' && n.net > 0 && !p.sealed }
    for (const [k, v] of Object.entries(on) as [Alarm, boolean][]) if (v && !this.lit.has(k)) { this.lit.set(k, k === 'net' || k === 'hypo' ? 'seen' : 'new'); if (k !== 'hypo') rec.events.push({ w: this.clock, label: { leak: 'heat leak', xray: 'X-ray loss', beta: 'beta limit', wall: 'wall load over limit', net: 'net power' }[k as 'leak'] }) } else if (!v && k === 'net') this.lit.delete(k)
    if (r.s.ending !== 'steady') this.boost = 1
    this.milestones(r.s, rec)
    const area = 2 * Math.PI * p.radius * p.length; this.hurt.heat(n.wallLoad, x.t - this.wallT); this.wallT = x.t; if (x.ending === 'beta') this.hurt.burst(n.W / area)
    if (this.hurt.melted > 5e-5 && !this.lit.has('melt')) { this.lit.set('melt', 'new'); this.onstage?.('melting'); rec.events.push({ w: this.clock, label: `wall melted, ${(this.hurt.melted * 1000).toPrecision(2)} mm` }) }
    const dead = r.s.ending !== 'running' && r.s.ending !== 'steady', faded = r.s.ending === 'steady' && r.s.verdict !== 'net' && r.s.verdict !== 'held'
    if (this.running && (dead || faded)) { this.running = false; this.lit.set('out', 'new'); rec.events.push({ w: this.clock, label: 'plasma out' }); this.archive.finish(); if (this.scramming) { this.sw.bank = false; this.scramming = false } this.onend?.(r.s) }
    if (this.hurt.melted > BREACH && !this.emergency) this.breach()
  }
  /** Each milestone counts once a shot, and only while the plasma is truly being held. */
  private milestones(x: Snap, rec: ShotRecord) {
    if (x.p.sealed || x.ending !== 'steady' || (x.verdict !== 'net' && x.verdict !== 'held')) return
    const tag = x.p.best ? 'Tipping over not counted, not proof' : x.p.turbulence < 0.1 ? 'Live model, hypothetical leakage' : 'Live model only, level 0'
    const hit = (id: string, title: string, sub: string, big: boolean) => { if (this.seen.has(id)) return; this.seen.add(id); this.win = { title, sub: `${sub}. ${tag}.` }; rec.wins!.push({ frc: 'FRC record', any: 'Time record', net: 'Net power' }[id]!); rec.events.push({ w: this.clock, label: title.toLowerCase() }); this.boost = 1; this.onwin?.(big) }
    for (const q of this.records()) if (x.t > q.seconds) hit(q.id, q.id === 'frc' ? 'Longest FRC hold' : 'Longest plasma ever', `Held past ${time(q.seconds).join(' ')}, set by ${q.holder}`, q.id === 'any')
    if (x.now.net > 0) hit('net', x.p.best ? 'Net power, on paper' : 'Net power', `${power(x.now.net).join(' ')} more electricity out than in`, true)
  }
  step(dt: number) {
    if ((this.noteAge -= dt) < 0) this.note = ''
    this.fright = Math.max(0, this.fright - dt * 0.09); this.quiet -= dt; if (this.dare > 0 && (this.dare -= dt) <= 0) this.dare = 0
    if (!this.running) this.hurt.cool(dt); this.serve(); this.machine(dt); if (dt > 0) this.forecast(dt)
    if (this.watching && !this.next && !this.running && !this.emergency && (this.hush -= dt) < 0) { this.watched = this.watching; this.watching = ''; this.fire(true) }
    // a SCRAM holds the field until the plasma has cooled, then ramps it down
    const goal = this.sw.bank && this.charge >= 1 ? this.set.B : 0, d = goal - this.field, rate = (this.emergency?.id === 'quench' ? 16 : d < 0 ? 7 : this.field > 20 ? rampPast(this.field) : this.settled ? 7 : Math.min(this.set.B, 20) / 10) * dt; // past its rating the supply struggles, so there is time to heed the warnings
    this.field += Math.sign(d) * Math.min(Math.abs(d), rate)
    if (!this.running || this.paused) return
    this.wall = Math.min(this.wall + dt, 0.25); if (this.rec) this.clock += dt
    if (!this.busy) { this.busy = true; this.ask({ id: 'advance', wall: this.wall, B: Math.max(this.field, 0.05), heat: this.sw.heaters ? this.set.heat : 0, scram: this.scramming, boost: this.boost, most: this.patience(this.wall) }); this.wall = 0 }
  }
  /** Longest the shot may run in this much watching time: the wall climbs at most so fast, and the plasma pushes out at most so fast. */
  private patience(wall: number) {
    const n = this.shot?.now; if (!n) return Infinity; let most = Infinity
    if (this.hurt.T > 500 || Wall.settles(n.wallLoad) > 1000) most = this.hurt.pace(n.wallLoad, RISE * wall, DEEP * wall)
    if (n.beta > 0.7 && n.dWdt > 0 && !this.shot!.p.sealed) most = Math.min(most, (0.02 * wall * n.W) / n.beta / n.dWdt)
    return most
  }
  /** Pumps, cooling, bank and gas, and what happens if they fail. */
  private machine(dt: number) {
    const s = this.sw, lp = Math.log10(this.pressure), T0 = this.magnetT, tell = (n: number, k: Stage) => { if (this.auto && this.stage < n) { this.stage = n; this.onstage?.(k) } }
    if (this.auto) { // the sequencer throws each switch when the machine is ready for it
      s.pumps = true; tell(1, 'pumps'); if (this.pressure < 1) { s.cryo = true; tell(2, 'cryo') } if (s.cryo && this.magnetT <= 25) { s.bank = true; tell(3, 'bank') } if (s.bank && this.charge >= 1) { s.gas = true; tell(4, 'field') } if (s.gas && this.gas > 0) s.heaters = true
    }
    this.pressure = 10 ** Math.min(5, Math.max(-6, lp + (s.pumps ? -0.55 : 0.08) * dt))
    if (s.cryo && (this.pressure < 1 || T0 < 292)) this.magnetT = Math.max(COLD_K, T0 - dt * ((T0 - COLD_K) / 6.5 + 1)); else if (!s.cryo) this.magnetT = Math.min(293, T0 + dt * (this.field > 0.5 ? 2.2 : 4))
    this.charge = Math.min(1, Math.max(0, this.charge + (s.bank && T0 <= 25 ? dt / 16 : s.bank ? 0 : -dt / 5))); if (!s.bank) this.settled = false
    const up = this.charge >= 1 && Math.abs(this.field / this.set.B - 1) < 0.01; this.gas = Math.min(1, Math.max(0, this.gas + (s.gas ? (up ? dt / 3 : 0) : -dt)))
    const ready = !this.next; if (ready && !this.wasReady) { this.settled = true; this.auto = false; if (!this.running) this.onstage?.('ready') } this.wasReady = ready || (this.wasReady && this.settled)
    // cooling lost with the field up: the coils warm until they stop superconducting
    if (this.warming) { if (!this.lit.has('cold')) { this.lit.set('cold', 'new'); this.onstage?.('warming') } }
    else if (this.lit.has('cold') && !this.emergency) { this.lit.delete('cold'); if (s.cryo && this.field > 0.5) this.onstage?.('saved') }
    if (this.field > 0.5 && this.magnetT >= quenchTemp(this.field) && !this.emergency) {
      const J = magnetEnergy(this.field, this.set.radius, this.set.length), B = this.field; s.bank = s.heaters = s.gas = false; this.charge = 0; this.magnetT = 95; this.rec?.events.push({ w: this.clock, label: 'magnet quench' }); this.lit.set('quench', 'new')
      this.alarm({ id: 'quench', title: 'Magnet quench', why: `The coils warmed past ${quenchTemp(B).toFixed(0)} K and stopped superconducting. ${power(J).join(' ').replace('W', 'J')} of stored energy, like ${kgTNT(J).toPrecision(2)} kg of TNT, is boiling off the coolant.`, todo: 'Helium pushes out the air you breathe. On a real site everyone leaves.' }, J)
    }
    // too much field: the coils stretch, and past nine tenths of their strength they start to tear
    const pull = this.strain; if (pull > 0.7 && !this.emergency) { if (!this.lit.has('coil')) { this.lit.set('coil', 'new'); this.onstage?.('strain') } } else if (pull < 0.65 && !this.emergency) { this.lit.delete('coil'); this.warned = false }
    if (pull > 0.9) { if (!this.warned && !this.emergency) { this.warned = true; this.lit.set('coil', 'new'); this.onstage?.('final') } this.tear += dt * tearRate(pull) } else this.tear = Math.max(0, this.tear - dt * 0.2)
    if (this.tear >= 1 && !this.emergency) {
      const J = magnetEnergy(this.field, this.set.radius, this.set.length), B = this.field; this.scram(); Object.assign(s, { pumps: false, cryo: false, bank: false, gas: false, heaters: false }); this.field = this.charge = this.gas = this.tear = 0; this.magnetT = 293; this.pressure = 1e5; this.rec?.events.push({ w: this.clock, label: 'magnet exploded' })
      this.alarm({ id: 'explode', title: 'Magnet explosion', why: `At ${B.toFixed(1)} T the field pushed outward with ${((B * B) / (8e-7 * Math.PI) / 1e5).toFixed(0)} times the pressure of the air, more than the steel could hold. It released ${power(J).join(' ').replace('W', 'J')}, like ${kgTNT(J).toPrecision(2)} kg of TNT.`, todo: 'This was the magnet, not the fuel. A fusion reactor cannot go off like a bomb.' }, J, true)
    }
    if (this.running && this.shot && this.hurt.heatShare > 0.7 && this.shot.now.wallLoad > 8e6 && !this.lit.has('hot')) { this.lit.set('hot', 'new'); this.onstage?.('hot') }
    if (this.running && this.hurt.T > 1100 && !this.seen.has('glow')) { this.seen.add('glow'); this.onstage?.('glow') }
    if (this.running && this.shot && this.shot.now.beta > 0.82 && this.swell > 0.004 && !this.shot.p.sealed && !this.seen.has('bulge')) { this.seen.add('bulge'); this.onstage?.('bulge') }
    const e = this.emergency; if (e) { e.age += dt; e.air += (e.oxygen - e.air) * (1 - Math.exp(-dt / 7)); if (e.silenced && !this.running && this.field < 0.1 && e.age > 6) { this.emergency = null; this.lit.clear(); this.onstage?.('clear') } }
  }
  private breach() {
    const p = this.set, micro = p.fuel === 'D-T' ? formationDensity(p) * Math.PI * p.radius ** 2 * p.length * 0.5 * 3.016 * 1.6605e-27 * 1e9 : 0
    this.scram(); Object.assign(this.sw, { pumps: false, gas: false, bank: false }); this.auto = false; this.pressure = 1e5
    this.alarm({ id: 'melt', title: 'Wall melt', why: `The plasma's heat melted about ${(this.hurt.melted * 1000).toPrecision(2)} mm of tungsten. The cooling pipes behind it have likely split.${micro ? ` ${micro >= 1e5 ? (micro / 1e6).toPrecision(2) + ' grams' : micro.toPrecision(2) + ' micrograms'} of radioactive tritium, the fuel in that shot, can escape.` : ''}`, todo: 'Air is in the vessel and the dust is radioactive. On a real site everyone leaves.' })
  }
  private alarm(e: Omit<Emergency, 'age' | 'silenced' | 'glass' | 'oxygen' | 'air'>, J = 0, bang = false) {
    // does the window hold? Gas pressure in the hall, plus the blast if there was one. Behind sound glass a tenth of the gas still finds its way in.
    const push = gasPush(J) + (bang ? blast(J) : 0), glass = push > GLASS_PA, o2 = oxygen(heliumGas(J) * (glass ? 0.5 : 0.1)); if (J > 0) e.why += glass ? ` The window took ${(push / 1000).toFixed(0)} kPa and broke.` : ` The window took ${(push / 1000).toPrecision(2)} kPa and held.`
    this.auto = false; this.emergency = { ...e, age: 0, silenced: false, glass, oxygen: o2, air: 20.9 }; this.lit.set('evac', 'new'); this.onstage?.(e.id) }
  /** Short state for the readout strip: word, then detail. */
  get status(): [string, string] {
    if (this.dare > 0) return ['Are you sure?', 'press Fire again']
    if (!this.emergency && this.eta < 20) return [this.doom, `in ${Math.ceil(this.eta)} seconds`]
    if (!this.emergency && this.strain > 0.7) return [this.strain > 0.9 ? 'Coils tearing' : 'Coil strain', `${(this.strain * 100).toFixed(0)}% of breaking strength`]
    if (this.emergency) return ['Evacuate', this.emergency.title.toLowerCase()]
    if (this.note) return [this.note, '']
    if (this.warming) return ['Cooling lost', `${this.magnetT.toFixed(0)} K, quench at ${quenchTemp(this.field).toFixed(0)} K`]
    if (this.running && this.shot) return this.scramming ? ['SCRAM', 'cooling down'] : this.shot.ending === 'steady' ? ['Steady', 'T+ ' + time(this.shot.t).join(' ')] : ['Burning', 'T+ ' + time(this.shot.t).join(' ')]
    return this.next ? [this.next, this.progress] : ['Ready', 'press Fire']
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
    case 'held': if (s.first.chi === 0) return ['Hot as it gets', `Steady at ${degrees(s.now.T)}. No real machine can do this.`]; return ['Held, no net power', `Uses ${power(-s.now.net).join(' ')} more than it makes.`]
    default: return ['Burning', '']
  }
}
export const dotWeight = (p: Params, count: number) => (formationDensity(p) * Math.PI * p.radius ** 2 * p.length) / count
export const previewRates = (p: Params) => rates(p.T0, formationDensity(p), p)
