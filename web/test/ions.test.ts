import { describe, expect, it } from 'vitest'
import { IonSim } from '../src/physics/ions'
const base = { count: 400, seed: 3, radius: 0.066, halfLength: 0.2343, B0: 5, keV: 32 }
describe('ion pusher', () => {
  it('gives the textbook gyroradius and gyration period in a uniform field', () => {
    const s = new IonSim({ ...base, count: 1, uniformField: true })
    s.pos.set([0, 0.3, 0]); s.vel.set([0, 0, s.vth])
    let lo = Infinity, hi = -Infinity, cross: number[] = [], last = s.vel[2]
    for (let i = 0; i < 2000; i++) { s.step(); lo = Math.min(lo, s.pos[1]); hi = Math.max(hi, s.pos[1]); if (last < 0 && s.vel[2] >= 0) cross.push(s.seconds); last = s.vel[2] }
    const m = 2.5 * 1.66053907e-27, e = 1.602176634e-19
    expect(((hi - lo) / 2) * base.radius).toBeCloseTo(Math.sqrt(32000 * e * m) / (e * 5), 5) // 5.76 mm
    const T = (cross.at(-1)! - cross[0]) / (cross.length - 1)
    expect(Math.abs(T / ((2 * Math.PI * m) / (e * 5)) - 1)).toBeLessThan(0.002)
  })
  const drift = (dt: number) => {
    const s = new IonSim({ ...base, dt }), n = base.count, p0 = new Float64Array(n).fill(NaN), e0 = Array.from({ length: n }, (_, i) => s.energy(i))
    let dE = 0, dP = 0
    const total = Math.round(1000 / dt)
    for (let t = 0; t < total; t++) {
      if (t % 50) { s.step(); continue }
      const p = s.pos.slice(), v = s.vel.slice(); s.step()
      for (let i = 0; i < n; i++) if (s.inside[i]) {
        const j = 3 * i, vy = (v[j + 1] + s.vel[j + 1]) / 2, vz = (v[j + 2] + s.vel[j + 2]) / 2 // velocity at the same instant as p
        const P = p[j + 1] * vz - p[j + 2] * vy + s.flux(p[j], p[j + 1], p[j + 2])
        if (Number.isNaN(p0[i])) p0[i] = P
        dP = Math.max(dP, Math.abs(P - p0[i]) / 0.125); dE = Math.max(dE, Math.abs(s.energy(i) / e0[i] - 1))
      }
    }
    console.log(`dt ${dt}, ${(s.seconds * 1e6).toFixed(2)} us: worst energy error ${dE.toExponential(1)}, worst momentum error ${dP.toExponential(1)} of peak flux, ${s.alive}/${n} inside`)
    return { dE, dP, alive: s.alive }
  }
  it('conserves energy and canonical angular momentum, and improves as the step shrinks', () => {
    const a = drift(0.05), b = drift(0.025)
    expect(a.alive).toBeGreaterThan(50); expect(a.dE).toBeLessThan(1e-9); expect(a.dP).toBeLessThan(0.01)
    expect(a.dP / b.dP).toBeGreaterThan(3) // second-order method: half the step, a quarter of the error
    expect(Math.abs(a.alive - b.alive)).toBeLessThan(20)
  })
  it('starts with the temperature asked for, and repeats exactly for the same seed', () => {
    const a = new IonSim({ ...base, count: 20000 }), b = new IonSim({ ...base, count: 20000 })
    let sum = 0; for (let i = 0; i < 20000; i++) sum += a.energy(i)
    expect(Math.abs(sum / 20000 / 48 - 1)).toBeLessThan(0.02) // mean energy = 3/2 T
    for (let i = 0; i < 40; i++) { a.step(); b.step() } expect(a.pos).toEqual(b.pos)
  })
})
