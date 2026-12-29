import { expect, test } from 'vitest'
import { START, swirls } from '../src/physics/best'
import { PRESETS, formationDensity, preview, rates } from '../src/physics/power'
import { electrons } from '../src/research/electrons'
const get = (n: string) => PRESETS.find((p) => p.name === n)!.p
test('swirls match the run they came from, stop past the exact limit, and shrink with a push', () => {
  const q = { orbit: 0.001, vt: 1e6, radius: 0.1, length: (Math.PI * 0.05) / (0.11 * 0.46), T: 10 }, s = swirls(q, START)
  expect(s.tilt).toBeCloseTo(0.11, 6); expect(s.chi).toBeCloseTo((0.189 * 1e-6 * 1e6) / 0.05, 6); expect(s.stretched).toBe(false); expect(swirls(q, { ...START, push: true }).chi).toBeCloseTo(s.chi / 5.16, 6)
  expect(swirls({ ...q, length: 0.8 }, START).chi).toBe(0); expect(swirls({ ...q, length: 0.83 }, START).grows).toBe(true)
})
test('the push for The dream needs the voltage in the research log', () => { const p = get('The dream'), v = swirls({ orbit: 0.0058, vt: 1.11e6, radius: p.radius, length: p.length, T: 32 }, START).volts; expect(v).toBeGreaterThan(36e3); expect(v).toBeLessThan(46e3) })
test('electron hold is the logged estimate, and the old model is untouched', () => {
  const p = get('The dream'), e = electrons(p); const r = rates(p.T0, formationDensity(p), { ...p, best: { ...START, slope: 1, te: 0.33 } })
  expect(r.tau).toBeLessThan(2 * Math.max(e.tau.M1, e.tau.M2)); expect(preview(p).verdict).toBe('net') // The dream as published: the toy model with turbulence off
})
test('no small preset makes net power with realistic leaks', () => { for (const n of ['Honest try', 'The dream', 'Dirty vacuum']) for (const push of [false, true]) expect(preview({ ...get(n), best: { ...START, push } }).verdict).not.toBe('net') })
test('the most common answers read right', async () => {
  const { assess, RING } = await import('../src/console/bestsheet'), b = (n: string) => ({ ...get(n), turbulence: 1, best: START })
  expect(assess(b('Honest try'), 0.65).title).toBe('Ruled out'); const d = assess(b('The dream'), 0.36); expect(d.title).toBe('Ruled out'); expect(d.why).toContain('Swirls'); expect(d.steps).toHaveLength(6)
  expect(assess(b('Big iron'), 1).title).toBe('Not ruled out yet'); expect(assess(b('Big iron'), null).mark).toBe('wait'); console.log(assess({ ...RING, best: START }, 0.4))
})
