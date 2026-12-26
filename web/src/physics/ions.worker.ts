import { IonSim, type IonSetup } from './ions'
export const TRAILS = 36
let sim: IonSim
export type IonFrame = { points: Float32Array; trail: Float32Array; steps: number; alive: number; seconds: number; stepSeconds: number }
self.onmessage = (e: MessageEvent<{ setup?: IonSetup; steps: number }>) => {
  if (e.data.setup) sim = new IonSim(e.data.setup)
  const n = sim.inside.length, k = e.data.steps, trail = new Float32Array(k * TRAILS * 3)
  for (let s = 0; s < k; s++) {
    sim.step()
    for (let i = 0; i < TRAILS; i++) for (let c = 0; c < 3; c++) trail[(s * TRAILS + i) * 3 + c] = sim.inside[i] ? sim.pos[3 * i + c] : NaN
  }
  const points = new Float32Array(4 * n) // x, y, z in plasma radii, then energy in keV (negative = lost)
  for (let i = 0; i < n; i++) { points[4 * i] = sim.pos[3 * i]; points[4 * i + 1] = sim.pos[3 * i + 1]; points[4 * i + 2] = sim.pos[3 * i + 2]; points[4 * i + 3] = sim.inside[i] ? sim.energy(i) : -1 }
  const out: IonFrame = { points, trail, steps: k, alive: sim.alive, seconds: sim.seconds, stepSeconds: sim.stepSeconds }
  ;(self as unknown as Worker).postMessage(out, [points.buffer, trail.buffer])
}
