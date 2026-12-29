// Live zero-dimensional power balance (REACTOR_SPEC.md section 6). SI units, temperatures in keV.
// tag: physics = reactivities, bremsstrahlung, energy bookkeeping. tag: simplified = everything about heat leakage,
// orbit loss, one temperature for ions and electrons, impurities that radiate but do not dilute the fuel.
import { TOP, synchrotron } from './hot'
import { leaks, type Best } from './best'
import { AMU, E, MU0 } from './constants'
export { AMU, E, MU0 }
export type Fuel = 'D-T' | 'D-D' | 'D-He3'
export interface Params { B: number; radius: number; length: number; beta: number; T0: number; heat: number; turbulence: number; zeff: number; fuel: Fuel; overhead: number; /** Heat leak switched off. Impossible, for curiosity only. */ sealed?: boolean; /** Heat leaks from our own tested simulations instead of the turbulence knob. */ best?: Best }

// Bosch & Hale, Nucl. Fusion 32 (1992) 611, table VII. Fits hold to 100 keV (190 keV for D-He3).
type Fit = { BG: number; mc2: number; C: number[]; max: number }
const FIT = {
  DT: { BG: 34.3827, mc2: 1124656, C: [1.17302e-9, 1.51361e-2, 7.51886e-2, 4.60643e-3, 1.35e-2, -1.0675e-4, 1.366e-5], max: 100 },
  DDn: { BG: 31.397, mc2: 937814, C: [5.4336e-12, 5.85778e-3, 7.68222e-3, 0, -2.964e-6, 0, 0], max: 100 },
  DDp: { BG: 31.397, mc2: 937814, C: [5.65718e-12, 3.41267e-3, 1.99167e-3, 0, 1.0506e-5, 0, 0], max: 100 },
  DHe3: { BG: 68.7508, mc2: 1124572, C: [5.51036e-10, 6.41918e-3, -2.02896e-3, -1.9108e-5, 1.35776e-4, 0, 0], max: 190 },
} satisfies Record<string, Fit>
export type Reaction = keyof typeof FIT
/** Fusion reactivity in m^3/s. Held at the edge of the fit above its valid range. */
export function reactivity(r: Reaction, T: number) {
  const { BG, mc2, C, max } = FIT[r]; T = Math.min(Math.max(T, 1e-3), max)
  const th = T / (1 - (T * (C[1] + T * (C[3] + T * C[5]))) / (1 + T * (C[2] + T * (C[4] + T * C[6]))))
  const xi = ((BG * BG) / (4 * th)) ** (1 / 3)
  return C[0] * th * Math.sqrt(xi / (mc2 * T ** 3)) * Math.exp(-3 * xi) * 1e-6
}
/** Momentum per charge (tesla metres): gyroradius times field for a fusion product. */
const rigidity = (MeV: number, A: number, Z: number) => Math.sqrt(2 * A * AMU * MeV * 1e6 * E) / (Z * E)
// `pairs` = reacting pairs per n_ion^2. Charged-product energies in MeV from the NRL Plasma Formulary.
type Branch = { sv: Reaction; pairs: number; MeV: number; charged: [number, number][]; neutrons: number }
const FUELS: Record<Fuel, { mass: number; Z: number; ePerIon: number; Z4: number; Zfuel: number; branches: Branch[] }> = {
  'D-T': { mass: 2.5, Z: 1, ePerIon: 1, Z4: 1, Zfuel: 1, branches: [{ sv: 'DT', pairs: 0.25, MeV: 17.6, charged: [[3.52, 0.27]], neutrons: 1 }] },
  'D-D': { mass: 2, Z: 1, ePerIon: 1, Z4: 1, Zfuel: 1, branches: [
    { sv: 'DDp', pairs: 0.5, MeV: 4.03, charged: [[1.01, rigidity(1.01, 3.016, 1)], [3.02, rigidity(3.02, 1.007, 1)]], neutrons: 0 },
    { sv: 'DDn', pairs: 0.5, MeV: 3.27, charged: [[0.82, rigidity(0.82, 3.015, 2)]], neutrons: 1 }] },
  'D-He3': { mass: 2.5, Z: 1.5, ePerIon: 1.5, Z4: 6.25, Zfuel: 5 / 3, branches: [{ sv: 'DHe3', pairs: 0.25, MeV: 18.3, charged: [[3.6, rigidity(3.6, 4.0015, 2)], [14.7, rigidity(14.7, 1.007, 1)]], neutrons: 0 }] },
}
export interface Rates { T: number; beta: number; W: number; fusion: number; alpha: number; alphaLost: number; xray: number; conduction: number; heat: number; dWdt: number; tau: number; tauNeeded: number; chi: number; chiClassical: number; rhoI: number; gross: number; net: number; Q: number; wallLoad: number; neutrons: number }

/** Ion density at formation, from the requested beta. */
export const formationDensity = (p: Params) => (p.beta * p.B ** 2) / (2 * MU0) / ((1 + FUELS[p.fuel].ePerIon) * p.T0 * 1000 * E)
export const volume = (p: Params) => Math.PI * p.radius ** 2 * p.length
export const heatCapacity = (n: number, p: Params) => 1.5 * n * (1 + FUELS[p.fuel].ePerIon) * 1000 * E * volume(p) // J per keV

export function rates(T: number, n: number, p: Params): Rates {
  const f = FUELS[p.fuel], V = volume(p), a = p.radius, B = Math.max(p.B, 1e-3), W = heatCapacity(n, p) * T
  let fusion = 0, alpha = 0, charged = 0, neutrons = 0
  for (const b of f.branches) {
    const r = b.pairs * n * n * reactivity(b.sv, T) * V
    fusion += r * b.MeV * 1e6 * E; neutrons += r * b.neutrons
    for (const [MeV, rig] of b.charged) { const P = r * MeV * 1e6 * E; charged += P; alpha += P * Math.min(1, Math.max(0, 1 - rig / B / a)) }
  }
  const ne = n * f.ePerIon, xray = 5.35e-37 * (p.zeff - 1 + f.Zfuel) * ne * ne * Math.sqrt(T) * V
  const m = f.mass * AMU, rhoI = Math.sqrt(m * T * 1000 * E) / (f.Z * E * B)
  const nu = (4.8e-8 * f.Z4 * n * 1e-6 * 17) / Math.sqrt(f.mass) / (T * 1000) ** 1.5
  const chiClassical = 2 * rhoI ** 2 * nu, own = p.best && !p.sealed ? leaks({ T, n, B, radius: a, length: p.length, mass: f.mass, charge: f.Z, ePerIon: f.ePerIon, chiBumps: chiClassical }, p.best) : null
  const chi = own ? a ** 2 / (5.78 * own.tau) : chiClassical + (p.turbulence * (rhoI / a) * T * 1000) / B
  const free = p.sealed ? xray + synchrotron(ne, T, B) * V : xray // with the leak off, circling electrons are what is left to cool it
  if (p.sealed) { const gross = 0.35 * (fusion + p.heat); return { T, W, beta: ((1 + f.ePerIon) * n * T * 1000 * E) / (B ** 2 / (2 * MU0)), fusion, alpha, alphaLost: charged - alpha, xray: free, conduction: 0, heat: p.heat, dWdt: alpha + p.heat - free, tau: W / Math.max(free, 1e-9), tauNeeded: W / Math.max(alpha + p.heat, 1e-9), chi: 0, chiClassical, rhoI, gross, net: gross - p.heat / 0.6 - p.overhead, Q: p.heat > 0 ? fusion / p.heat : Infinity, wallLoad: (free + charged - alpha) / (2 * Math.PI * a * p.length), neutrons } }
  const tau = a ** 2 / (5.78 * chi), conduction = W / tau, gain = alpha + p.heat - xray
  const gross = 0.35 * (fusion + p.heat)
  return { T, W, beta: ((1 + f.ePerIon) * n * T * 1000 * E) / (B ** 2 / (2 * MU0)), fusion, alpha, alphaLost: charged - alpha, xray, conduction, heat: p.heat, dWdt: gain - conduction, tau, tauNeeded: gain > 0 ? W / gain : Infinity, chi, chiClassical, rhoI, gross, net: gross - p.heat / 0.6 - p.overhead, Q: p.heat > 0 ? fusion / p.heat : Infinity, wallLoad: (conduction + xray + charged - alpha) / (2 * Math.PI * a * p.length), neutrons }
}

export type Ending = 'running' | 'steady' | 'fizzle' | 'radiative' | 'beta' | 'scram'
const G = 1 - Math.SQRT1_2, COLD = 0.02
/** One plasma, stepped with a stiffly stable implicit method (SDIRK2) and an adaptive step. */
export class Shot {
  t = 0; T: number; n: number; private readonly n0: number; ending: Ending = 'running'; now: Rates; peakT: number; bestQ = 0; steps = 0; scrammed = false
  readonly W0: number; energy = { heat: 0, alpha: 0, xray: 0, conduction: 0 }
  private h: number; private calm = 0; private calmFrom = 0; private cap: number
  constructor(public p: Params) {
    this.T = this.peakT = p.T0; this.n = this.n0 = formationDensity(p); this.cap = heatCapacity(this.n, p); this.W0 = this.cap * p.T0
    this.now = rates(this.T, this.n, p); this.h = (1e-3 * this.W0) / (this.now.conduction + this.now.xray + this.now.alpha + p.heat)
  }
  get over() { return this.ending !== 'running' && this.ending !== 'steady' }
  /** Change the controls that stay live during a shot. */
  adjust(c: Partial<Pick<Params, 'B' | 'heat' | 'overhead'>>) {
    if (Object.entries(c).every(([k, v]) => this.p[k as 'B'] === v)) return
    this.p = { ...this.p, ...c }; this.calm = 0; if (this.ending === 'steady') this.ending = 'running'
    this.now = rates(this.T, this.n, this.p); this.h = Math.min(this.h, this.now.tau * 0.01); this.check()
  }
  scram() { this.scrammed = true; if (this.p.sealed) { this.p = { ...this.p, sealed: false }; this.ending = 'running' } this.adjust({ heat: 0, B: this.p.B * (1 + 1e-12) }) } // a SCRAM lets the heat leak again
  private f(W: number) { return rates(W / this.cap, this.n, this.p) }
  private solve(base: number, k: number, guess: number): number | null { // W - k*dW/dt(W) = base
    const g = (W: number) => W - k * this.f(W).dWdt - base
    let lo = 0, hi = guess; if (base + k * this.p.heat <= 0) return null
    for (let i = 0; g(hi) < 0; i++) { lo = hi; hi *= 1.3; if (i > 60) return null }
    let W = guess, gw = g(W)
    for (let i = 0; i < 80; i++) {
      if (Math.abs(gw) < 1e-12 * guess) return W
      if (gw > 0) hi = W; else lo = W
      const d = W * 1e-5, s = (g(W + d) - gw) / d, nx = W - gw / s
      W = nx > lo && nx < hi ? nx : (lo + hi) / 2; if (hi - lo < 1e-14 * guess) return W; gw = g(W)
    }
    return W
  }
  /** Advance by up to dt seconds of plasma time. `each` sees every internal step. */
  advance(dt: number, each?: (s: Shot) => void) {
    const end = this.t + dt; if (this.p.sealed) { this.boil(end, each); return }
    while (this.t < end * (1 - 1e-15) && !this.over) {
      const h = Math.min(this.h, end - this.t), W0 = this.cap * this.T
      const W1 = this.solve(W0, G * h, W0); if (W1 === null) { this.h = h / 4; continue }
      const a = this.f(W1), W2 = this.solve(W0 + h * (1 - G) * a.dWdt, G * h, W1); if (W2 === null) { this.h = h / 4; continue }
      const b = this.f(W2), err = (h * G * Math.abs(b.dWdt - a.dWdt)) / W0 / 2e-4
      if (err > 1) { this.h = h * Math.max(0.2, 0.9 / Math.sqrt(err)); continue }
      if (h === this.h) this.h = h * Math.min(3, 0.9 / Math.sqrt(Math.max(err, 1e-3)))
      for (const k of ['heat', 'alpha', 'xray', 'conduction'] as const) this.energy[k] += h * ((1 - G) * a[k] + G * b[k])
      this.t += h; this.T = W2 / this.cap; this.now = b; this.steps++
      this.peakT = Math.max(this.peakT, this.T); if (Number.isFinite(b.Q)) this.bestQ = Math.max(this.bestQ, b.Q)
      this.check(); each?.(this)
    }
  }
  /** Heat leak off: the plasma heats at the field's pressure limit, thinning as it goes, until light carries the heat off. */
  private boil(end: number, each?: (s: Shot) => void) {
    const most = (T: number) => (0.98 * this.p.B ** 2) / (2 * MU0) / ((1 + FUELS[this.p.fuel].ePerIon) * T * 1000 * E)
    for (let i = 0; i < 4000 && this.t < end * (1 - 1e-15) && !this.over; i++) {
      this.n = Math.min(this.n0, most(this.T)); const r = rates(this.T, this.n, this.p), thin = this.n < this.n0, cap = heatCapacity(this.n, this.p) * (thin ? 5 / 3 : 1) // pushing back the field costs heat too
      const d = r.dWdt / cap, level = this.T * 0.02, h = Math.min(end - this.t, level / Math.max(Math.abs(d), 1e-30)); const T = Math.min(TOP, Math.max(COLD / 2, this.T + d * h))
      this.t += h; this.T = T; this.n = Math.min(this.n0, most(T)); this.now = rates(T, this.n, this.p); this.steps++; this.energy.heat += r.heat * h; this.energy.alpha += r.alpha * h; this.energy.xray += r.xray * h
      this.peakT = Math.max(this.peakT, T); if (Number.isFinite(r.Q)) this.bestQ = Math.max(this.bestQ, r.Q)
      const next = this.now.dWdt, level2 = Math.abs(next) < 0.03 * (r.heat + r.alpha + r.xray) || T >= TOP || (Math.sign(next) !== Math.sign(r.dWdt))
      if (T < COLD) { this.ending = this.scrammed ? 'scram' : 'radiative'; each?.(this); return }
      if (level2) { this.ending = 'steady'; this.t = Math.max(this.t, Math.min(end, this.t + 1e30)); each?.(this); return } // balanced: light carries off all that goes in
      this.ending = 'running'; each?.(this)
    }
  }
  private check() {
    if (this.p.sealed) return
    const r = this.now
    if (r.beta > 1 + 1e-9) { this.ending = 'beta'; return }
    if (this.T < COLD) { this.ending = this.scrammed ? 'scram' : this.lossCause(); return }
    if (Math.abs(r.dWdt) < 1e-3 * (r.conduction + r.xray)) { if (!this.calm) this.calmFrom = this.t; this.calm = 1; if (this.t - this.calmFrom > 3 * r.tau) this.ending = 'steady' }
    else { this.calm = 0; if (this.ending === 'steady') this.ending = 'running' }
  }
  lossCause(): 'fizzle' | 'radiative' { return this.energy.xray > this.energy.conduction ? 'radiative' : 'fizzle' }
  /** What this run amounts to, in one word. A plasma that settled far below its start has fizzled. */
  get verdict() {
    if (this.ending !== 'steady') return this.ending
    if (this.p.sealed) return 'held'
    if (this.T < 0.5 * this.p.T0) return this.lossCause()
    return this.now.net > 0 ? 'net' : 'held'
  }
}
export type Verdict = Shot['verdict']
export function preview(p: Params) { const s = new Shot(p); while (!s.over && s.ending !== 'steady' && s.steps < 20000 && s.t < 300) s.advance(Math.max(s.now.tau, 1e-9) * 2); return s }

const honest: Params = { B: 5, radius: 0.066, length: 1.24, beta: 0.5, T0: 10, heat: 1e6, turbulence: 1, zeff: 1.2, fuel: 'D-T', overhead: 0 }
export const PRESETS: { name: string; p: Params }[] = [
  { name: 'Honest try', p: honest },
  { name: 'Big iron', p: { ...honest, B: 20, radius: 1, length: 10, beta: 0.02, T0: 16, heat: 50e6 } },
  { name: 'The dream', p: { ...honest, radius: 0.0657, length: 1.238, beta: 0.05, T0: 32, heat: 4310, turbulence: 0 } },
  { name: 'Dirty vacuum', p: { ...honest, radius: 0.5, length: 3, T0: 3, heat: 10e6, zeff: 4 } },
  { name: 'Send it', p: { ...honest, B: 20, radius: 1, length: 10, beta: 1, T0: 60, heat: 50e6, turbulence: 2, zeff: 4 } },
]
