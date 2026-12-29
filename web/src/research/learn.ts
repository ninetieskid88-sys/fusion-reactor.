// What the facility learns from its own shots.
// tag: physics-method, simplified data. This is how real labs do it: fit an empirical scaling law for heat leakage to
// every past shot, predict the next one, then compare. It never sees the live model's leakage formula, only the results.
// Until detailed simulations or real data feed it, it is learning the behaviour of the Level 0 live model.
import { risk } from '../physics/hazards'
import { formationDensity, rates, type Params, type Rates } from '../physics/power'
import { LIMITS, fromDial, toDial, type Knob } from '../physics/limits'
export interface Past { p: Params; recs: { now: Rates; field: number }[]; first: Rates; verdict: string; guess?: Guess | null }
export interface Guess { tau: number; from: number }
export interface Law { c: number; k: number[]; shots: number; points: number; span: [number, number][]; tested: boolean[] }
export const NAMES = ['field', 'radius', 'temperature', 'turbulence'] as const
const x = (B: number, a: number, T: number, turb: number) => [Math.log(B), Math.log(a), Math.log(T), Math.log(turb + 1e-3)]

/** Fit ln(leakage) = c + sum k_i x_i by ridge-damped least squares, each shot counting equally. */
export function learn(all: Past[]): Law | null {
  const shots = all.filter((s) => !s.p.sealed && !s.p.best) // nothing to learn from a shot with the heat leak switched off
  const X: number[][] = [], y: number[] = [], w: number[] = []
  for (const s of shots) {
    const top = Math.max(...s.recs.map((r) => r.now.T)), good = s.recs.filter((r) => r.now.T > 0.4 * top && // the hot phase only: cold plasma leaks by a different rule
       r.now.chi > 0 && r.field > 0.1), n = Math.min(40, good.length)
    for (let i = 0; i < n; i++) { const r = good[Math.floor((i * good.length) / n)]; X.push(x(r.field, s.p.radius, r.now.T, s.p.turbulence)); y.push(Math.log(r.now.chi)); w.push(1 / n) }
  }
  if (!X.length) return null
  const W = w.reduce((a, b) => a + b), mean = [0, 1, 2, 3].map((j) => X.reduce((a, r, i) => a + w[i] * r[j], 0) / W), my = y.reduce((a, v, i) => a + w[i] * v, 0) / W
  const span = [0, 1, 2, 3].map((j) => [Math.min(...X.map((r) => r[j])), Math.max(...X.map((r) => r[j]))] as [number, number]), tested = span.map(([a, b]) => b - a > 0.1)
  const A = [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => X.reduce((a, r, m) => a + w[m] * (r[i] - mean[i]) * (r[j] - mean[j]), 0) / W + (i === j ? 1e-6 : 0))), b = [0, 1, 2, 3].map((i) => X.reduce((a, r, m) => a + w[m] * (r[i] - mean[i]) * (y[m] - my), 0) / W)
  for (let i = 0; i < 4; i++) if (!tested[i]) { for (let j = 0; j < 4; j++) A[i][j] = A[j][i] = 0; A[i][i] = 1; b[i] = 0 } // never varied: nothing learned
  for (let i = 0; i < 4; i++) for (let r = 0; r < 4; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = 0; c < 4; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i] }
  const k = b.map((v, i) => v / A[i][i])
  return { c: my - k.reduce((a, v, i) => a + v * mean[i], 0), k, shots: shots.length, points: X.length, span, tested }
}
export const leakage = (l: Law, B: number, a: number, T: number, turb: number) => Math.exp(l.c + x(B, a, T, turb).reduce((s, v, i) => s + v * l.k[i], 0))
/** Power balance with the learned leakage in place of the formula. */
export function expect(l: Law, p: Params) {
  const r = rates(p.T0, formationDensity(p), p), chi = leakage(l, p.B, p.radius, p.T0, p.turbulence), conduction = (r.W * 5.78 * chi) / p.radius ** 2
  return { tau: p.radius ** 2 / (5.78 * chi), need: conduction + r.xray - r.alpha, fusion: r.fusion, wall: (conduction + r.xray + r.alphaLost) / (2 * Math.PI * p.radius * p.length) }
}
export interface Idea { p: Params; why: string }
/** Never suggest heating that wrecks the wall: ease the heating, then the field, until the damage forecast is clear. */
export function spare(i: Idea): Idea {
  let p = i.p; const harm = () => { const r = risk(p).risk; return !r.burst && r.melted > 0 } // a burst from self-heating is different: near it lie the best shots, so the desk asks first instead
  if (!harm()) return i
  for (let k = 0; k < 40 && harm(); k++) p = p.heat > LIMITS.heat[0] * 1.5 && k < 25 ? { ...p, heat: Math.max(LIMITS.heat[0], p.heat * 0.7) } : { ...p, B: Math.max(LIMITS.B[0], p.B * 0.85) }
  return { p, why: i.why + ' Turned down to spare the wall.' }
}
/** The most useful next shot: first try what has never been varied, then follow the learned law, but never more than twice outside what has been tested. */
export const nextIdea = (shots: Past[], now: Params): Idea => { const { best: _, ...toy } = now; return spare(idea(shots, toy)) } // learns the toy model only
function idea(shots: Past[], now: Params): Idea {
  const same = shots.filter((s) => s.p.fuel === now.fuel && s.p.turbulence === now.turbulence && s.p.zeff === now.zeff && !s.p.best), l = learn(same)
  if (!l) return { p: now, why: 'No shots yet at this leakage, impurity and fuel. Fire this one first.' }
  const base = [...same].sort((a, b) => b.first.tau / b.first.tauNeeded - a.first.tau / a.first.tauNeeded)[0].p
  const change = (k: Knob, f: number) => { const [lo, hi] = LIMITS[k], v = base[k] * f; return v <= hi && v >= lo ? v : base[k] / f }
  if (!l.tested[1]) return { p: { ...base, radius: change('radius', 1.5) }, why: 'Radius has never been varied. Change only that and see.' }
  if (!l.tested[0]) return { p: { ...base, B: change('B', 1.5) }, why: 'Field has never been varied. Change only that and see.' }
  let seed = 7 + shots.length * 101; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
  const near = (v: number, i: number) => Math.log(v) > l.span[i][0] - Math.LN2 && Math.log(v) < l.span[i][1] + Math.LN2
  const hot = same.map((s) => s.p.T0), tMax = Math.min(60, 1.5 * Math.max(...hot)), tMin = Math.max(5, Math.min(...hot) / 1.5) // too cold to fuse is no use
  let best: Params | null = null, score = -Infinity, bestE = 0
  for (let i = 0; i < 6000; i++) {
    const c: Params = { ...(best && i % 3 ? best : base) }, size = i % 3 ? 0.08 : 0.5
    for (const k of ['B', 'radius', 'length', 'T0', 'beta'] as const) c[k] = fromDial(k, toDial(k, c[k]) + (rnd() - 0.5) * size)
    c.beta = Math.max(c.beta, 0.5) // a field-reversed plasma cannot exist much below this
    if (!near(c.B, 0) || !near(c.radius, 1) || c.T0 > tMax || c.T0 < tMin) continue
    const e = expect(l, c), over = Math.max(e.wall / 10e6, e.need / LIMITS.heat[1], e.need < LIMITS.heat[0] ? 1.5 : 0) // self-heating past balance runs away to the pressure limit
    c.heat = Math.min(LIMITS.heat[1], Math.max(LIMITS.heat[0], e.need)); const net = 0.35 * (e.fusion + c.heat) - c.heat / 0.6, v = over > 1 ? -1e15 * Math.log(over) - 1e12 : net
    if (v > score) { score = v; best = c; bestE = net }
  }
  if (!best) return { p: base, why: 'No usable change found.' }
  if (score <= -1e12) return { p: best, why: `No setting near past shots works at this leakage. This misses by the least, about ${Math.exp((-score - 1e12) / 1e15).toPrecision(2)} times over a limit.` }
  const a = Math.abs(bestE), watts = a >= 1e9 ? (bestE / 1e9).toFixed(1) + ' GW' : a >= 1e6 ? (bestE / 1e6).toFixed(1) + ' MW' : a >= 1e3 ? (bestE / 1e3).toFixed(1) + ' kW' : bestE.toFixed(0) + ' W'
  return { p: best, why: `Best of 6,000 options near past shots. Expects ${watts} net.` }
}
