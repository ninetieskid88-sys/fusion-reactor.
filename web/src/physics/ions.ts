// tag: physics (each ion's path) in a simplified field.
// Boris pusher for D-T average ions in a stretched Hill's-vortex FRC field.
// NOT included yet: collisions, turbulence, electric fields, the ions' effect on the field, fusion.
// Leapfrog: stored velocities are half a step behind the positions.
// Internal units: length = plasma radius a, time = 1/gyrofrequency at field B0. The axis is x.
const E = 1.602176634e-19, U = 1.66053907e-27
export interface IonSetup { count: number; seed: number; radius: number; halfLength: number; B0: number; keV: number; uniformField?: boolean; dt?: number; mass?: number; charge?: number }

export class IonSim {
  readonly pos: Float64Array; readonly vel: Float64Array; readonly inside: Uint8Array
  readonly k: number; readonly omega: number; readonly vth: number
  readonly dt: number; steps = 0; alive: number
  private keVPerV2: number
  constructor(readonly set: IonSetup) {
    const m = (set.mass ?? 2.5) * U, n = set.count
    this.dt = set.dt ?? 0.05
    this.k = set.halfLength / set.radius
    this.omega = ((set.charge ?? 1) * E * set.B0) / m
    this.vth = Math.sqrt((set.keV * 1000 * E) / m) / (this.omega * set.radius)
    this.keVPerV2 = (0.5 * m * (this.omega * set.radius) ** 2) / (1000 * E)
    this.pos = new Float64Array(3 * n); this.vel = new Float64Array(3 * n); this.inside = new Uint8Array(n).fill(1); this.alive = n
    const rand = mulberry(set.seed)
    const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand())
    for (let i = 0; i < n; i++) {
      let x = 0, y = 0, z = 0
      do { // density follows the magnetic flux: zero at the edge, highest on the ring at r = a/sqrt(2)
        x = (2 * rand() - 1) * this.k; y = 2 * rand() - 1; z = 2 * rand() - 1
      } while (rand() * 0.125 > this.flux(x, y, z))
      this.pos.set([x, y, z], 3 * i); this.vel.set([gauss() * this.vth, gauss() * this.vth, gauss() * this.vth], 3 * i)
    }
  }
  /** Poloidal flux, positive inside the closed-field region. */
  flux(x: number, y: number, z: number) { const r2 = y * y + z * z; return 0.5 * r2 * (1 - r2 - (x * x) / (this.k * this.k)) }
  get seconds() { return (this.steps * this.dt) / this.omega }
  get stepSeconds() { return this.dt / this.omega }
  energy(i: number) { const v = this.vel, j = 3 * i; return this.keVPerV2 * (v[j] ** 2 + v[j + 1] ** 2 + v[j + 2] ** 2) }
  step() {
    const { pos, vel, inside, k } = this, DT = this.dt, k2 = 1 / (k * k), h = DT / 2, uni = this.set.uniformField
    for (let i = 0, j = 0; i < inside.length; i++, j += 3) {
      if (!inside[i]) continue
      const x = pos[j], y = pos[j + 1], z = pos[j + 2], u2 = x * x * k2
      const tx = uni ? h : (1 - 2 * (y * y + z * z) - u2) * h, ty = uni ? 0 : x * y * k2 * h, tz = uni ? 0 : x * z * k2 * h
      const s = 2 / (1 + tx * tx + ty * ty + tz * tz), vx = vel[j], vy = vel[j + 1], vz = vel[j + 2]
      const ax = vx + vy * tz - vz * ty, ay = vy + vz * tx - vx * tz, az = vz + vx * ty - vy * tx
      const wx = vx + (ay * tz - az * ty) * s, wy = vy + (az * tx - ax * tz) * s, wz = vz + (ax * ty - ay * tx) * s
      vel[j] = wx; vel[j + 1] = wy; vel[j + 2] = wz
      const nx = (pos[j] = x + wx * DT), ny = (pos[j + 1] = y + wy * DT), nz = (pos[j + 2] = z + wz * DT)
      if (!uni && ny * ny + nz * nz + nx * nx * k2 > 1) { inside[i] = 0; this.alive-- } // crossed the edge: counted as lost
    }
    this.steps++
  }
}
function mulberry(a: number) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
