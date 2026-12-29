// Question A2: do electrons leak the heat anyway? An estimate from published measurements, by the method and marks fixed in
// docs/PREDICTIONS.md. tag: simplified = every extrapolation here. tag: physics = the collisional minimum (Braginskii, NRL Formulary).
import { E, MU0 } from '../physics/constants'
import { formationDensity, rates, type Params } from '../physics/power'
/** TAE's C-2U: Gota et al. 2017, Nuclear Fusion 57, 116021, figure 8 and text. T in eV, tau in s, pressure from (Ti + Te) = 1 keV and beta = 0.9. */
export const C2U = { T: 126, tau: 0.24e-3, a: 0.35, n: 2.5e19, B: Math.sqrt((2 * MU0 * 2.5e19 * 1000 * E) / 0.9), power: 1.8 }
const ME = 9.1093837e-31, SLACK = { M1: 2.6, M2: 2.3 }
/** Electron heat diffusivity across the field from collisions alone, m^2/s. n in m^-3, T in eV. */
export function least(n: number, T: number, B: number) {
  const cc = n * 1e-6, ln = T > 10 ? 24 - Math.log(Math.sqrt(cc) / T) : 23 - Math.log(Math.sqrt(cc) / T ** 1.5), hit = (3.44e5 * T ** 1.5) / (cc * ln), spin = (E * B) / ME
  return (4.664 * T * E) / (ME * spin ** 2 * hit) / 1.5
}
const hold = (a: number, chi: number) => a ** 2 / (5.78 * chi)
export const MULTIPLE = hold(C2U.a, least(C2U.n, C2U.T, C2U.B)) / C2U.tau
export type Verdict = 'kills' | 'supports' | 'not settled'
export function electrons(p: Params) {
  const n = formationDensity(p), T = p.T0 * 1000, r = rates(p.T0, n, p), gain = r.alpha + r.heat - r.xray, best = hold(p.radius, least(n, T, p.B))
  const needed = gain > 0 ? r.W / 2 / gain : Infinity, S1 = C2U.tau * (p.radius / C2U.a) ** 2, M1 = S1 * (T / C2U.T) ** C2U.power // half the heat is in the electrons (hydrogen fuels)
  const tau = { M1, M2: best / MULTIPLE, S1, S2: best / 20, S3: Math.min(best, M1 * (p.B / C2U.B) ** 2) }, short = Object.fromEntries(Object.entries(tau).map(([k, t]) => [k, needed / t])) as typeof tau
  const all = (f: (k: 'M1' | 'M2') => boolean) => f('M1') && f('M2'), verdict: Verdict = all((k) => short[k] > SLACK[k]) ? 'kills' : all((k) => short[k] < 1 / SLACK[k]) ? 'supports' : 'not settled'
  return { needed, best, tau, short, verdict }
}
/** How many times wider a design has to be, same field, heat and density, before one way of estimating says it holds its electron heat. */
export function wider(p: Params, k: 'M1' | 'M2') {
  const s = (x: number) => electrons({ ...p, radius: p.radius * x, heat: p.heat * x * x }).short[k]; let a = 1, b = 1; if (s(1) <= 1) return 1
  while (s(b) > 1) { b *= 1.5; if (b > 1e4) return Infinity } for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (s(m) > 1) a = m; else b = m } return b
}
