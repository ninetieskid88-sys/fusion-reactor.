import { expect, test } from 'vitest'
import { Shot, preview, PRESETS } from '../src/physics/power'
import { spare } from '../src/research/learn'
import { BREACH, MELT_K, Wall, risk } from '../src/physics/hazards'
import { deadly, milestone, onSuit, synchrotron, wallWords } from '../src/physics/hot'
const base = { ...PRESETS[0].p, sealed: true }
test('synchrotron loss matches the textbook figure', () => { // NRL: 6.21e-28 B^2 n T W/cm3 at low temperature (gauss, cm^-3, eV)
  const nrl = 6.21e-28 * 5e4 ** 2 * 1e14 * 1000 * 1e6 // W/m3
  expect(synchrotron(1e20, 1, 5) / nrl).toBeCloseTo(1, 1)
})
test('with the leak off it climbs until light carries the heat away, and more heating means hotter', () => {
  const hot = [1e6, 5e7, 5e9].map((heat) => { const s = preview({ ...base, heat }); expect(s.ending).toBe('steady'); expect(Math.abs(s.now.dWdt) / (s.now.heat + s.now.alpha)).toBeLessThan(0.06); expect(s.now.beta).toBeLessThan(1); expect(s.now.wallLoad * 2 * Math.PI * base.radius * base.length).toBeGreaterThan(0.9 * heat); return s.T })
  console.log('T', hot.map((t) => t.toPrecision(3)).join(' ')); expect(hot[0]).toBeGreaterThan(30); expect(hot[1]).toBeGreaterThan(hot[0]); expect(hot[2]).toBeGreaterThan(hot[1])
})
test('turning the heating down cools it again', () => { const s = new Shot({ ...base, heat: 5e7 }); s.advance(1); const T = s.T; s.adjust({ heat: 1e6 }); s.advance(1); expect(s.T).toBeLessThan(T); s.scram(); s.advance(5); expect(s.ending).toBe('scram') })
test('plain words', () => { expect(milestone(12)[1]).toMatch(/aim/); expect(milestone(9e5)[1]).toMatch(/protons/); expect(wallWords(1500)).toMatch(/orange/); expect(onSuit(300)).toBeLessThan(5); expect(onSuit(3000)).toBeGreaterThan(5e4); expect(deadly(1e17)).toBeLessThan(1) })
test('damage forecast flags the dangerous preset only, and Suggest never proposes one', () => {
  for (const q of PRESETS) { const r = risk(q.p).risk; expect(r.melted > BREACH).toBe(q.name === 'Send it') }
  const i = spare({ p: PRESETS.find((q) => q.name === 'Send it')!.p, why: '' }), r = risk(i.p).risk; expect(r.melted).toBe(0); expect(i.why).toMatch(/spare/)
})
test('slowed time: the wall climbs no faster than asked, and melts at the asked pace', () => {
  const w = new Wall(); let n = 0; while (w.T < MELT_K && n++ < 100) { const T = w.T; w.heat(1e9, w.pace(1e9, 170, 1e-4)); expect(w.T - T).toBeLessThan(171) } expect(n).toBeGreaterThan(18)
  const m = w.melted; w.heat(1e9, w.pace(1e9, 170, 1e-4)); expect(w.melted - m).toBeCloseTo(1e-4, 6); expect(new Wall().pace(1e6, 500, 1)).toBe(Infinity)
})
