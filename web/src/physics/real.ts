// Your settings on the real model (model/ions.c, the same code the big tests run). It answers two things a real machine
// must get right before anything else: do the ions stay in the field, and could it hold its heat if there were no turbulence at all?
import type { Fuel, Params } from './power'
import { AMU, E, rates, formationDensity } from './power'
import { WASM } from './ions.wasm'
export interface Model { memory: WebAssembly.Memory; seed(s: number): void; load(n: number, k: number, vth: number): number; follow(a: number, b: number, steps: number, dt: number, uniform: number): number; wander(x: number, h: number, n: number, steps: number, batches: number, on: number, out: number): number }
export async function model() { const b = Uint8Array.from(atob(WASM), (c) => c.charCodeAt(0)); return (await WebAssembly.instantiate(b, {})).instance.exports as unknown as Model }

export const IONS = 10000, DT = 0.05, STEPS = 20000
/** Exact answers from experiment/exact.py: the leak itself, and what method 1 reads after watching for two collision times. */
export const EXACT: Record<number, { chi: number; watched: number }> = { 5: { chi: 0.374925, watched: 0.367736 }, 10: { chi: 0.196151, watched: 0.195226 }, 20: { chi: 0.099473, watched: 0.099326 }, 40: { chi: 0.049932, watched: 0.049914 } }
export const LIVE = { h: 0.002, group: 256 }
const FUEL: Record<Fuel, [mass: number, charge: number, electrons: number]> = { 'D-T': [2.5, 1, 1], 'D-D': [2, 1, 1], 'D-He3': [2.5, 1.5, 1.5] }
/** The number N in: hold time = radius^2 / (N * leak), for a field-reversed plasma k times longer than wide. From fade_number() in experiment/sim.py. tag: simplified */
const SHAPE = [[1, 26.84], [2, 22.82], [3, 22.07], [5, 21.69], [9.39, 21.53], [20, 21.49]]
export function shape(k: number) { const u = 1 / Math.max(1, k) ** 2; for (let i = 1; i < SHAPE.length; i++) { const [a, A] = SHAPE[i - 1], [b, B] = SHAPE[i]; if (k <= b) return A + ((B - A) * (1 / a ** 2 - u)) / (1 / a ** 2 - 1 / b ** 2) } return 21.48 }
export interface Setup { k: number; vth: number; seconds: number; /** ions swing this wide, m */ swing: number; /** seconds: the longest heat could be held, if ions bumping into each other were the only leak */ best: number; needed: number; toy: number }
export function setup(p: Params): Setup {
  const [mass, charge, electrons] = FUEL[p.fuel], v = Math.sqrt((p.T0 * 1000 * E) / (mass * AMU)), omega = (charge * E * p.B) / (mass * AMU), k = p.length / 2 / p.radius, r = rates(p.T0, formationDensity(p), { ...p, sealed: false })
  // ions leak heat; electrons share theirs with them and are taken to leak nothing, which is as kind as it gets
  return { k, vth: v / omega / p.radius, seconds: (STEPS * DT) / omega, swing: v / omega, best: (1.5 * (1 + electrons) * p.radius ** 2) / (shape(k) * r.chiClassical), needed: r.tauNeeded, toy: r.tau }
}
export type Answer = 'no' | 'leaves' | 'close' | 'maybe'
/** What the real model can and cannot say. It can rule a design out. It can never say a design works. The field shape is simplified, so anything within a factor of 2 is too close to call. */
export const answer = (s: Setup, kept: number): Answer => (s.best < s.needed / 2 ? 'no' : kept < 0.2 ? 'leaves' : s.best < s.needed * 2 ? 'close' : 'maybe')
