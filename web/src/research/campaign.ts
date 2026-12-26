// Full auto: thousands of experiments on the Level 0 live model, as fast as the computer allows.
// The question: how leaky may the plasma be, at each size, and still give a house 1 kW? Every shot carries its own
// leakage setting, so the search climbs towards designs that survive more of it. The same code runs in the cloud and on
// the page, and a batch is repeated exactly by its seed. tag: physics-method on a simplified model. It finds what the
// model allows, loopholes included. It cannot show that any of this works.
import { E, preview, rates, formationDensity, type Fuel, type Params, type Rates } from '../physics/power'
import { fromDial, toDial, type Knob } from '../physics/limits'
import { coilStrain } from '../physics/hazards'
export const GOAL = 1000, WALL = 10e6, NEUTRON_WALL = 5e6 // W of net electricity; W/m2 on the wall
/** Fits a double garage: 6 m long, 3 m across the magnet, which is 3.75 plasma radii out. */
export const homely = (p: Params) => p.length <= 6 && p.radius <= 0.4
const FUELS: Fuel[] = ['D-T', 'D-He3', 'D-D'], BINS = 20, COPIES = 24, NEED = 22
export interface Trial { p: Params; ok: boolean; score: number; why: string; net: number; fusion: number; wall: number; neutron: number; T: number; tau: number; leak: number }
export interface Best extends Trial { id: number; at: number; sturdy: number; agree: number }
export interface Batch { n: number; at: number; seed: number; fired: number; checks: number; passed: number; best: number; news: string[]; sample: Trial[]; where: 'cloud' | 'page' | 'github' | 'kaggle' }
export interface Campaign { fired: number; checks: number; passed: number; batches: number; since: number; at: number; cells: Record<string, Best | Trial>; log: Batch[] }
export const fresh = (at = 0): Campaign => ({ fired: 0, checks: 0, passed: 0, batches: 0, since: at, at, cells: {}, log: [] })
export const neutronWall = (r: Rates, p: Params) => (r.neutrons * (p.fuel === 'D-D' ? 2.45 : 14.1) * 1e6 * E) / (2 * Math.PI * p.radius * p.length)
const r3 = (v: number) => (Number.isFinite(v) ? +v.toPrecision(4) : v > 0 ? 1e99 : 0)
/** Fire one experiment and judge it. */
export function trial(p: Params): Trial {
  const s = preview(p), r = s.now, first = rates(p.T0, formationDensity(p), p), neutron = neutronWall(r, p)
  const over = Math.max(r.wallLoad / WALL, neutron / NEUTRON_WALL, coilStrain(p.B) / 0.9)
  const held = s.ending === 'steady' && s.T >= 0.5 * p.T0
  const ok = held && r.net >= GOAL && over <= 1
  // passing shots are ranked by the leakage they put up with, failures by how close they came
  const leak = r.chi / rates(r.T, formationDensity(p), { ...p, turbulence: 1 }).chi // 1 = the model's ordinary turbulent leakage
  const score = ok ? leak : !held ? -4 - Math.min(9, Math.max(0, Math.log10(Math.max(first.tauNeeded === Infinity ? 1e9 : first.tauNeeded / first.tau, 1)))) : over > 1 ? -1 - Math.log10(over) : -2 - Math.min(1.9, Math.log10(1 + Math.max(0, GOAL - r.net) / GOAL) / 5)
  const why = ok ? 'Net power' : s.ending === 'beta' ? 'Pressure burst' : !held ? (s.lossCause() === 'radiative' ? 'Radiated away' : 'Heat leaked away') : over > 1 ? (neutron / NEUTRON_WALL >= over ? 'Too many neutrons' : 'Wall too hot') : 'Used more than it made'
  return { p, ok, score: r3(score), why, net: r3(r.net), fusion: r3(r.fusion), wall: r3(r.wallLoad), neutron: r3(neutron), T: r3(r.T), tau: r3(r.tau), leak: r3(leak) }
}
export function random(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const cell = (p: Params) => `${p.fuel}:${Math.min(BINS - 1, Math.floor(toDial('radius', p.radius) * BINS))}`
/** The power balance solved directly at its resting point: a second method that never steps through time. */
function rest(t: Trial) { const n = formationDensity(t.p); let lo = t.T * 0.8, hi = t.T * 1.2; const f = (T: number) => rates(T, n, t.p).dWdt; if (f(lo) < 0 || f(hi) > 0) return Infinity; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m } return Math.abs(rates(lo, n, t.p).net / t.net - 1) }
const KNOBS = ['B', 'radius', 'length', 'beta', 'T0', 'zeff'] as const
const tidy = (p: Params) => { for (const k of [...KNOBS, 'heat', 'turbulence'] as const) p[k] = r3(p[k]); return p }
/** The next experiment: a blind guess, or a change to the best one so far at some size. */
function propose(c: Campaign, rnd: () => number): Params {
  const keys = Object.keys(c.cells), gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd())
  const p: Params = { B: 5, radius: 0.1, length: 1, beta: 0.7, T0: 15, heat: 1e4, turbulence: 0, zeff: 1.2, fuel: 'D-T', overhead: 0 }
  if (!keys.length || rnd() < 0.2) {
    for (const k of KNOBS) p[k] = fromDial(k, rnd()); p.zeff = 1 + rnd() ** 2; p.turbulence = 2 * rnd() ** 4; const f = rnd(); p.fuel = f < 0.6 ? 'D-T' : f < 0.85 ? 'D-He3' : 'D-D'
  } else {
    const from = c.cells[keys[Math.floor(rnd() * keys.length)]]; Object.assign(p, from.p); const wide = 10 ** (-2.3 + 1.6 * rnd())
    for (const k of KNOBS) if (rnd() < 0.6) p[k] = fromDial(k as Knob, toDial(k as Knob, p[k]) + gauss() * wide)
    if (from.ok) p.turbulence = Math.min(2, Math.max(0, p.turbulence * (1 + 0.6 * wide * (gauss() + 0.7)) + 1e-4 * rnd())); else p.turbulence *= rnd() < 0.5 ? 1 : rnd()
  }
  p.beta = Math.min(0.95, Math.max(0.5, p.beta)); p.zeff = Math.max(1.1, p.zeff); p.T0 = Math.max(2, p.T0) // a field-reversed plasma cannot exist much below beta 0.5; no real plasma is perfectly clean
  if (rnd() < 0.7) { const r = rates(p.T0, formationDensity(p), p); p.heat = r.conduction + r.xray - r.alpha } else p.heat *= Math.exp(gauss() * 0.3)
  p.heat = Math.min(50e6, Math.max(100, p.heat)); return tidy(p)
}
/** Does it survive the errors a real machine would have? Copies with every setting up to 3% out. */
function sturdy(t: Trial, rnd: () => number) { let n = 0; for (let i = 0; i < COPIES; i++) { const q = { ...t.p }; for (const k of [...KNOBS, 'heat', 'turbulence'] as const) q[k] *= 1 + 0.06 * (rnd() - 0.5); q.beta = Math.min(1, q.beta); q.zeff = Math.max(1, q.zeff); if (trial(q).ok) n++; if (n + COPIES - 1 - i < NEED) return n / COPIES } return n / COPIES }
/** How many times slower than normal the heat must leak. */
export const slower = (leak: number) => { const f = 1 / leak; return `${f >= 100 ? (+f.toPrecision(2)).toLocaleString('en') : f.toPrecision(2)} times` }
const size = (p: Params) => `${(p.radius * 200).toPrecision(2)} cm wide`
/** Fire one batch and learn from it. Changes `c` and returns the log entry. */
export function run(c: Campaign, seed: number, count: number, at: number, where: Batch['where'], until?: (b: Batch) => boolean): Batch {
  const rnd = random(seed), b: Batch = { n: ++c.batches, at, seed, fired: 0, checks: 0, passed: 0, best: 0, news: [], sample: [], where }, news = new Map<string, string>()
  while (b.fired < count && !until?.(b)) {
    const t = trial(propose(c, rnd)), k = cell(t.p), old = c.cells[k]; b.fired++; if (t.ok) { b.passed++; b.best = Math.max(b.best, t.score) }
    if (b.sample.length < 6 || (t.ok && b.sample.length < 12 && !(b.passed % 7))) b.sample.push(t)
    if (old && t.score <= old.score) continue
    if (!t.ok) { c.cells[k] = t; continue }
    const st = sturdy(t, rnd); b.checks += COPIES; if (st * COPIES < NEED) continue
    const agree = rest(t); if (agree > 0.02) continue
    c.cells[k] = { ...t, id: c.fired + b.fired, at, sturdy: r3(st), agree: r3(agree) }
    news.set(k, !old?.ok ? `First net power: ${t.p.fuel}, ${size(t.p)}` : `${t.p.fuel}, ${size(t.p)}: now works with heat leaking ${slower(t.leak)} slower than normal`)
  }
  c.fired += b.fired; c.checks += b.checks; c.passed += b.passed; c.at = at; b.best = r3(b.best)
  b.news = [...news.values()].slice(-8); c.log.push(b); if (c.log.length > 200) c.log = c.log.slice(-200) // older batches stay in the database
  return b
}
export const winners = (c: Campaign) => Object.values(c.cells).filter((t): t is Best => t.ok).sort((a, b) => b.score - a.score)
/** The lists people see. Settings that need far better insulation than any real machine are kept apart. */
export function lists(c: Campaign) { const w = winners(c); return { home: w.filter((t) => homely(t.p) && t.leak >= 0.1), hypo: w.filter((t) => homely(t.p) && t.leak < 0.1), large: w.filter((t) => !homely(t.p)) } }
/** Join two campaigns: the better design wins at each size, totals add up. */
export function merge(a: Campaign, b: Campaign): Campaign {
  const cells = { ...a.cells }; for (const [k, t] of Object.entries(b.cells)) if (!cells[k] || t.score > cells[k].score) cells[k] = t
  return { fired: a.fired + b.fired, checks: a.checks + b.checks, passed: a.passed + b.passed, batches: a.batches + b.batches, since: Math.min(a.since || b.since, b.since || a.since), at: Math.max(a.at, b.at), cells, log: [...a.log, ...b.log].sort((x, y) => x.at - y.at).slice(-200) }
}
