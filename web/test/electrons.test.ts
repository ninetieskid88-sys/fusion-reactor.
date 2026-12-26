import { expect, test } from 'vitest'
import { C2U, MULTIPLE, electrons, least, wider } from '../src/research/electrons'
import { PRESETS, formationDensity, rates } from '../src/physics/power'
const get = (n: string) => PRESETS.find((p) => p.name === n)!.p
test('the collisional minimum matches a hand calculation and falls as field squared', () => {
  expect(C2U.B).toBeGreaterThan(0.1); expect(C2U.B).toBeLessThan(0.11)
  // NRL: electron gyroradius 2.38 sqrt(T) / B cm. chi = 4.664 rho^2 / hit time / 1.5
  const rho = (2.38 * Math.sqrt(1000)) / 1e4 / 100, ln = 24 - Math.log(1e7 / 1000), hit = (3.44e5 * 1000 ** 1.5) / (1e14 * ln)
  expect(least(1e20, 1000, 1) / ((4.664 * rho ** 2) / hit / 1.5)).toBeCloseTo(1, 1); expect(least(1e20, 1000, 2) / least(1e20, 1000, 1)).toBeCloseTo(0.25, 6)
})
test('the estimate gives C-2U its own measured time back', () => {
  const p = { ...get('The dream'), B: C2U.B, radius: C2U.a, T0: C2U.T / 1000, beta: (2 * C2U.n * C2U.T * 1.602176634e-19 * 2 * 4e-7 * Math.PI) / C2U.B ** 2 }, e = electrons(p)
  expect(e.tau.M1 / C2U.tau).toBeCloseTo(1, 3); expect(e.tau.M2 / C2U.tau).toBeCloseTo(1, 3)
})
test('the logged verdicts, and how much wider The dream would have to be', () => {
  const dream = get('The dream'), d = electrons(dream), h = electrons(get('Honest try'))
  expect(MULTIPLE).toBeCloseTo(643.5, 0); expect(d.short.M1).toBeCloseTo(7.15, 1); expect(d.short.M2).toBeCloseTo(11.5, 1); expect(d.verdict).toBe('kills'); expect(d.short.S2).toBeLessThan(1)
  expect(h.short.M1).toBeCloseTo(2.73, 1); expect(h.short.M2).toBeCloseTo(26.2, 1); expect(h.verdict).toBe('kills')
  const nets = (['M1', 'M2'] as const).map((k) => { const x = wider(dream, k), q = { ...dream, radius: dream.radius * x, heat: dream.heat * x * x }; expect(electrons(q).short[k]).toBeCloseTo(1, 3); return [k, x, q.radius, rates(q.T0, formationDensity(q), q).net] })
  console.log(nets); expect(nets[0][1]).toBeCloseTo(2.28, 1); expect(nets[1][1]).toBeCloseTo(2.84, 1)
})
