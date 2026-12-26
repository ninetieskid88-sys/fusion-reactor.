// What can genuinely go wrong, worked out from the state of the machine. tag: simplified.
import { Shot, type Params } from './power'
const MU0 = 4e-7 * Math.PI
/** Energy held in the magnetic field inside the coils, joules: B²/2µ0 times the volume. The coils sit at 3.75 plasma radii, as drawn. */
export const magnetEnergy = (B: number, radius: number, length: number) => (B * B) / (2 * MU0) * Math.PI * (3.75 * radius) ** 2 * (length + 2 * radius)
export const COLD_K = 20
/** Temperature at which a high-temperature superconducting coil stops superconducting. A straight line: more field, less margin. */
export const quenchTemp = (B: number) => 77 - 1.5 * B
/** How fast the supply can push the field up past its 20 T rating, T/s, and how fast an overloaded coil tears (1 = apart). tag: visual only, paced so there is time to act */
export const rampPast = (B: number) => (B > 33 ? 0.3 : 0.9)
export const tearRate = (pull: number) => (pull >= 1 ? 0.14 : pull > 0.9 ? (pull - 0.9) * 0.8 : 0)
/** Pull on the coil, as a share of what cold high-strength steel can take (1,000 MPa). The field pushes outward with a pressure of B²/2µ0, and the coil is half as thick as its radius. 1 or more tears it apart. */
export const coilStrain = (B: number) => ((B * B) / (2 * MU0)) * 2 / 1000e6
export const kgTNT = (J: number) => J / 4.184e6

/** Tungsten wall. Surface temperature from textbook heat soak into a thick slab, limited by water cooling behind it when the load is steady. */
export const MELT_K = 3695, BREACH = 1e-3, BURST_S = 1e-3
const SOAK = Math.sqrt(110 * 19300 * 150), COOLED = 150e-6, PER_M3 = 17e9 // sqrt(k rho c); kelvin per W/m² with cooling; joules to heat and melt a cubic metre
export class Wall {
  T = 300; melted = 0; private E = 0; private t = 0
  /** Load q (W/m²) for dt seconds. */
  heat(q: number, dt: number) {
    if (!(dt > 0) || !(q > 0)) return
    this.E += q * dt; this.t += dt; this.T = 300 + Math.min((2 * this.E) / (SOAK * Math.sqrt(Math.PI * this.t)), q * COOLED)
    if (this.T > MELT_K) this.melted += (q * dt * Math.max(0, 1 - (MELT_K - 300) / COOLED / q)) / PER_M3
  }
  /** Seconds at load q before the surface climbs `up` kelvin, or `deep` metres more have melted. Lets the slow-motion view show the wall heating instead of skipping it. */
  pace(q: number, up: number, deep: number) {
    if (!(q > 0)) return Infinity
    if (this.T >= MELT_K) { const rate = (q * Math.max(0, 1 - (MELT_K - 300) / COOLED / q)) / PER_M3; return rate > 0 ? deep / rate : Infinity }
    const goal = this.T + up, at = (dt: number) => 300 + Math.min((2 * (this.E + q * dt)) / (SOAK * Math.sqrt(Math.PI * (this.t + dt))), q * COOLED)
    if (300 + q * COOLED <= goal) return Infinity
    let a = 1e-12, b = 1e4; if (at(b) < goal) return Infinity; if (at(a) > goal) return a
    for (let i = 0; i < 50; i++) { const m = Math.sqrt(a * b); if (at(m) < goal) a = m; else b = m } return b
  }
  /** Cooling once the plasma has gone. */
  cool(dt: number) { this.T = 300 + (this.T - 300) * Math.exp(-dt / 5) }
  /** Where the surface would settle under a steady load, kelvin. */
  static settles(q: number) { return 300 + q * COOLED }
  /** Share of the way to melting. */
  get heatShare() { return (this.T - 300) / (MELT_K - 300) }
  /** All the plasma's stored energy (J/m²) arriving at once, over about a millisecond. */
  burst(perArea: number) { const w = new Wall(); w.heat(perArea / BURST_S, BURST_S); this.T = Math.max(this.T, w.T); this.melted += w.melted }
}

/** Peak blast pressure (Pa) from energy J released R metres away (Sadovsky's formula). Only a tenth of the magnet's energy is taken as blast; the rest heats and throws metal. */
export function blast(J: number, R = 3) { const Z = R / Math.cbrt(Math.max(kgTNT(J) * 0.1, 1e-9)); return (84 / Z + 270 / Z ** 2 + 700 / Z ** 3) * 1000 }
/** Helium boiled off, as room-temperature gas (m³): 3% of the energy reaches liquid helium (20.7 kJ/kg), up to 2 tonnes held on site. A kilogram becomes 6 m³. */
export const heliumGas = (J: number) => Math.min(2000, (0.03 * J) / 20.7e3) * 6
export const HALL = 2000, ROOM = 160, GLASS_PA = 150e3
/** Pressure rise in the sealed reactor hall from that gas. */
export const gasPush = (J: number) => (heliumGas(J) / HALL) * 101e3
/** Oxygen left in a room (%) once gas has mixed in and pushed air out. Below 19.5 is unsafe, below 10 people pass out. */
export const oxygen = (gas: number, room = ROOM) => 20.9 * Math.exp(-gas / room)

export interface Risk { T: number; melted: number; burst: boolean }
/** What a shot would do to the wall, before firing it. */
export function risk(p: Params): { s: Shot; risk: Risk } {
  const s = new Shot(p), w = new Wall(); let last = 0; const note = (q: Shot) => { w.heat(q.now.wallLoad, q.t - last); last = q.t }
  while (!s.over && s.ending !== 'steady' && s.steps < 20000 && s.t < 300) s.advance(Math.max(s.now.tau, 1e-9) * 2, note)
  if (s.ending === 'beta') w.burst(s.now.W / (2 * Math.PI * p.radius * p.length)); else if (s.ending === 'steady') w.heat(s.now.wallLoad, 60)
  return { s, risk: { T: w.T, melted: w.melted, burst: s.ending === 'beta' } }
}
