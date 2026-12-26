import { describe, expect, it } from 'vitest'
import { EXACT, answer, model, setup, shape } from '../src/physics/real'
import { PRESETS } from '../src/physics/power'
const at = (m: Awaited<ReturnType<typeof model>>) => m.memory.buffer.byteLength - 64
describe('real model in the control room', () => {
  it('gives the same digits as the version the big tests run', async () => {
    const m = await model(), o = new Float64Array(m.memory.buffer, at(m), 3); m.seed(1); m.wander(5, 0.01, 32, 200, 50, 1, at(m)); expect(o[0] / o[2]).toBe(0.38370051069211814) // from model/ions.so, seed 1
  })
  it('gets the exact answer within its own give or take, and no leak without collisions', async () => {
    const m = await model(), o = new Float64Array(m.memory.buffer, at(m), 3); m.seed(7); m.wander(10, 0.005, 128, 400, 100, 1, at(m)); const n = o[2], a = o[0] / n, e = Math.sqrt((o[1] / n - a * a) / n); expect(Math.abs(a / EXACT[10].watched - 1)).toBeLessThan(0.03 + (3 * e) / EXACT[10].watched)
    o.fill(0); m.wander(10, 0.005, 128, 50, 1, 0, at(m)); expect(o[0]).toBeLessThan(1e-9)
  })
  it('rules out the honest try, finds the dream too close to call, and loses ions from a weak field', async () => {
    const [honest, , dream] = PRESETS.map((x) => setup(x.p)); expect(answer(honest, 0.5)).toBe('no'); expect(answer(dream, 0.5)).toBe('close'); expect(answer({ ...dream, best: dream.needed * 3 }, 0.5)).toBe('maybe'); expect(answer({ ...dream, best: dream.needed * 3 }, 0.1)).toBe('leaves'); expect(shape(1e3)).toBeCloseTo(21.48, 1); expect(shape(9.39)).toBeCloseTo(21.53, 2)
    const m = await model(), keep = (vth: number) => { m.seed(1); m.load(500, 9.39, vth); return m.follow(0, 500, 4000, 0.05, 0) / 500 }; expect(keep(0.01)).toBeGreaterThan(keep(0.3) + 0.2)
  })
})
