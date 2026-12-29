// "Most realistic": heat leaks taken from our own tested simulations and from measurements, in place of the desk's made-up turbulence knob.
// It can rule a design out. It can never say one works. docs/RESEARCH_LOG.md has every number used here, with its run.
import { E, MU0, AMU } from './constants'
import { C2U, MULTIPLE, least } from '../research/electrons'
import { shape } from './real'
/** What the operator can set on top of the desk's knobs. te: electron over ion temperature, used for the swirls only. slope: how far in from the edge the heat falls away, as a share of the radius. push: spin the plasma from outside. */
export interface Best { te: number; slope: number; push: boolean }
export const START: Best = { te: 1, slope: 0.5, push: false }
export const RANGE = { te: [0.33, 2], slope: [0.15, 1] } as const
const line = (xs: number[], ys: number[], x: number) => { if (x <= xs[0]) return ys[0]; for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]); return ys.at(-1)! }
/** Exact theory, checked to 0.01% (S1): no swirl can grow once pi x slope / machine length passes this. Against electron over ion temperature. */
export const limit = (te: number) => line([0.33, 0.5, 1, 2], [0.089, 0.122, 0.192, 0.273], te)
/** Run 20261229-0107-github-push, no push: heat leak in orbit^2 x thermal speed / slope, at three tilts, equal temperatures. */
const TILT = [0.08, 0.11, 0.15], LEAK = [0.253, 0.189, 0.121], ACTIVE = 0.46 /* wavenumber x orbit of the swirls that carry the heat, same run */
/** The same run: how much less leaked with a strong push and drag on the flow, the case that had settled. */
export const PUSHED = 5.16
export interface Swirls { chi: number; tilt: number; along: number; limit: number; grows: boolean; stretched: boolean; volts: number }
/** tag: simplified. A straight slab's answer carried to a ring, with half a wave fitting along the machine. vt m/s, orbit m. */
export function swirls(q: { orbit: number; vt: number; radius: number; length: number; T: number }, b: Best): Swirls {
  const slope = b.slope * q.radius, along = (Math.PI * slope) / q.length, tilt = along / ACTIVE, top = limit(b.te), grows = along < top
  const leak = tilt <= 0.15 ? line(TILT, LEAK, tilt) : 0.121 * Math.exp(-10.5 * (tilt - 0.15)) // past the last tested tilt, the trend carried on
  const k = (Math.PI * q.orbit) / q.radius, volts = ((2 * Math.SQRT2 * 0.2) / k ** 2) * q.T * 1000 * (q.orbit / slope)
  return { chi: grows ? ((leak * q.orbit ** 2 * q.vt) / slope) / (b.push ? PUSHED : 1) : 0, tilt, along, limit: top, grows, stretched: tilt < 0.08 || tilt > 0.15 || b.te !== 1 || q.orbit / slope > 0.05, volts }
}
/** Seconds the electrons' own heat lasts, carried from TAE's C-2U two ways (question A2). Neither is a simulation. */
export function electronHold(T: number, ne: number, B: number, radius: number): [trend: number, multiple: number] {
  return [C2U.tau * (radius / C2U.a) ** 2 * ((T * 1000) / C2U.T) ** C2U.power, radius ** 2 / (5.78 * least(ne, T * 1000, B)) / MULTIPLE]
}
export interface Leaks { ions: number; bumps: number; electrons: number; range: [number, number]; swirls: Swirls; tau: number }
/** Hold times in seconds. mass in protons, charge of an ion, ePerIon, T in keV, chiBumps m^2/s from ions bumping into each other. */
export function leaks(q: { T: number; n: number; B: number; radius: number; length: number; mass: number; charge: number; ePerIon: number; chiBumps: number }, b: Best): Leaks {
  const vt = Math.sqrt((q.T * 1000 * E) / (q.mass * AMU)), orbit = (vt * q.mass * AMU) / (q.charge * E * q.B), s = swirls({ orbit, vt, radius: q.radius, length: q.length, T: q.T }, b), F = shape(q.length / 2 / q.radius)
  const own = (chi: number) => (1.5 * q.radius ** 2) / (F * chi), range = electronHold(q.T, q.n * q.ePerIon, q.B, q.radius).sort((x, y) => x - y) as [number, number]
  const ions = own(q.chiBumps + s.chi), electrons = range[1] // the kinder of the two, so it is not the reason a design fails unless both say so
  return { ions, bumps: own(q.chiBumps), electrons, range, swirls: s, tau: (1 + q.ePerIon) / (1 / ions + q.ePerIon / electrons) }
}
/** Belova's fit to 3D ring simulations, with its front number of about 2: seconds for a small lean to grow 2.7 times. tag: simplified, published. https://w3.pppl.gov/~ebelova/aps_inv05.pdf */
export function tip(q: { n: number; B: number; radius: number; length: number; mass: number; orbit: number }) {
  const tall = q.length / 2 / q.radius, va = q.B / Math.sqrt(MU0 * q.n * q.mass * AMU); return ((q.radius * tall) / va / 2) * Math.exp((3 * tall * q.orbit) / q.radius)
}
