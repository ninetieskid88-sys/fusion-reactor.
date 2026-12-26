// What can genuinely go wrong, worked out from the state of the machine. tag: simplified.
const MU0 = 4e-7 * Math.PI
/** Energy held in the magnetic field inside the coils, joules: B²/2µ0 times the volume. The coils sit at 3.75 plasma radii, as drawn. */
export const magnetEnergy = (B: number, radius: number, length: number) => (B * B) / (2 * MU0) * Math.PI * (3.75 * radius) ** 2 * (length + 2 * radius)
export const COLD_K = 20
/** Temperature at which a high-temperature superconducting coil stops superconducting. A straight line: more field, less margin. */
export const quenchTemp = (B: number) => 77 - 1.5 * B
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
