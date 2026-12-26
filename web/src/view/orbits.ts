// tag: physics (single ions in an analytic field). Boris pusher in a Hill's-vortex FRC field.
// Lengths are in plasma radii, time in inverse gyrofrequency, so speed = gyroradius / plasma radius.
import { Vector3 } from 'three'
const field = (x: number, y: number, z: number, k: number): [number, number, number] => {
  const r2 = y * y + z * z
  const u = x / k
  return [1 - 2 * r2 - u * u, (y * x) / (k * k), (z * x) / (k * k)]
}
export function traceIon(rand: () => number, elong: number, rhoOverA: number, steps: number): Vector3[] | null {
  const dt = 0.08
  const ph = rand() * 6.283, r = 0.35 + 0.5 * rand()
  let x = (rand() - 0.5) * elong * 0.8, y = r * Math.cos(ph), z = r * Math.sin(ph)
  const c = 2 * rand() - 1, s = Math.sqrt(1 - c * c), q = rand() * 6.283, sp = rhoOverA * 1.7
  let v = [sp * c, sp * s * Math.cos(q), sp * s * Math.sin(q)]
  const out: Vector3[] = []
  for (let i = 0; i < steps; i++) {
    const t = field(x, y, z, elong).map((b) => (b * dt) / 2)
    const t2 = 2 / (1 + t[0] ** 2 + t[1] ** 2 + t[2] ** 2)
    const a = [v[0] + v[1] * t[2] - v[2] * t[1], v[1] + v[2] * t[0] - v[0] * t[2], v[2] + v[0] * t[1] - v[1] * t[0]]
    v = [v[0] + (a[1] * t[2] - a[2] * t[1]) * t2, v[1] + (a[2] * t[0] - a[0] * t[2]) * t2, v[2] + (a[0] * t[1] - a[1] * t[0]) * t2]
    x += v[0] * dt; y += v[1] * dt; z += v[2] * dt
    if (y * y + z * z + (x / elong) ** 2 > 0.98) return null // left the closed field region
    if (i % 4 === 0) out.push(new Vector3(x, y, z))
  }
  return out
}
