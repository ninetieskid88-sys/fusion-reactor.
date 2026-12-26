import { expect, test } from 'vitest'
import bundled from '../src/research/campaign.json'
import { GOAL, NEUTRON_WALL, WALL, fresh, homely, lists, merge, run, trial, winners, type Campaign } from '../src/research/campaign'
const saved = { ...(bundled.now as unknown as Campaign), log: [] }
test('the same seed repeats a batch exactly', () => {
  const a = fresh(), b = fresh(); run(a, 7, 1500, 1, 'page'); run(b, 7, 1500, 1, 'page'); expect(b).toEqual(a)
  const c = fresh(); run(c, 8, 1500, 1, 'page'); expect(c.cells).not.toEqual(a.cells)
})
test('it learns: more shots make net power later on than at the start', () => {
  const c = fresh(), first = run(c, 1, 3000, 1, 'page'); for (let i = 2; i < 6; i++) run(c, i, 3000, i, 'page')
  expect(c.log.at(-1)!.passed).toBeGreaterThan(first.passed * 3); expect(c.fired).toBe(15000); expect(winners(c).length).toBeGreaterThan(2)
}, 30000)
test('every saved design really works when fired again', () => {
  const w = winners(saved); expect(w.length).toBeGreaterThan(5)
  for (const t of w) { const again = trial(t.p); expect(again.ok).toBe(true); expect(again.net).toBeGreaterThanOrEqual(GOAL); expect(again.wall).toBeLessThanOrEqual(WALL); expect(again.neutron).toBeLessThanOrEqual(NEUTRON_WALL); expect(again.leak).toBeCloseTo(t.leak, 6); expect(t.sturdy).toBeGreaterThan(0.9); expect(t.agree).toBeLessThan(0.02) }
})
test('lists keep hypothetical and oversize designs apart, best first', () => {
  const l = lists(saved); for (const t of l.hypo) { expect(t.leak).toBeLessThan(0.1); expect(homely(t.p)).toBe(true) } for (const t of l.large) expect(homely(t.p)).toBe(false)
  for (const k of [l.home, l.hypo, l.large]) for (let i = 1; i < k.length; i++) expect(k[i].score).toBeLessThanOrEqual(k[i - 1].score)
})
test('joining two campaigns keeps the better design at each size', () => {
  const a = fresh(), b = fresh(); run(a, 1, 1500, 1, 'page'); run(b, 2, 1500, 2, 'cloud'); const m = merge(a, b); expect(m.fired).toBe(3000)
  for (const k of Object.keys(m.cells)) expect(m.cells[k].score).toBe(Math.max(a.cells[k]?.score ?? -99, b.cells[k]?.score ?? -99))
})
test('failures say why', () => {
  const p = { B: 5, radius: 0.066, length: 1.24, beta: 0.5, T0: 10, heat: 1e6, turbulence: 1, zeff: 1.2, fuel: 'D-T' as const, overhead: 0 }
  expect(trial(p)).toMatchObject({ ok: false, why: 'Heat leaked away' }); expect(trial({ ...p, B: 20, radius: 1, length: 10, beta: 0.9, T0: 20, turbulence: 0, heat: 5e7 }).ok).toBe(false)
})
