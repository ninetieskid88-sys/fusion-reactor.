import { describe, expect, it } from 'vitest'
import { E, PRESETS, Shot, formationDensity, heatCapacity, preview, rates, reactivity, type Params } from '../src/physics/power'
const near = (a: number, b: number, f: number) => expect(Math.abs(a / b - 1), `${a} vs ${b}`).toBeLessThan(f)
const P = (n: string) => PRESETS.find((p) => p.name === n)!.p
describe('reactivity', () => {
  it('D-T matches the spec values within 1%', () => { near(reactivity('DT', 10), 1.136e-22, 0.01); near(reactivity('DT', 20), 4.33e-22, 0.01) })
  it('D-D and D-He3 match the NRL Plasma Formulary table within 15%', () => { // independent, coarser table
    near(reactivity('DDn', 10) + reactivity('DDp', 10), 1.2e-24, 0.15); near(reactivity('DDn', 20) + reactivity('DDp', 20), 5.2e-24, 0.15)
    near(reactivity('DHe3', 20), 3.8e-24, 0.15); near(reactivity('DHe3', 50), 5.4e-23, 0.15) })
})
describe('the dream, held at 32 keV', () => {
  const p = P('The dream'), n = formationDensity(p), r0 = rates(32, n, { ...p, heat: 0 }), heat = r0.conduction + r0.xray - r0.alpha, r = rates(32, n, { ...p, heat })
  it('matches the spec within 5%', () => { near(n, 4.9e19, 0.05); near(r.tau, 2.6, 0.05); near(r.fusion, 19.5e3, 0.05); near(heat, 4.31e3, 0.05); near(r.net, 1.16e3, 0.05) })
})
describe('time stepping', () => {
  // small explicit steps, written separately from the solver under test
  const reference = (p: Params, tEnd: number, N: number) => { const n = formationDensity(p), c = heatCapacity(n, p), f = (T: number) => rates(T, n, p).dWdt / c, h = tEnd / N; let T = p.T0; for (let i = 0; i < N; i++) { const a = f(T), b = f(T + (h * a) / 2), d = f(T + (h * b) / 2), e = f(T + h * d); T += (h * (a + 2 * b + 2 * d + e)) / 6 } return T }
  for (const [name, t] of [['Honest try', 40e-6], ['Big iron', 3], ['Dirty vacuum', 0.05]] as const) it(`${name}: agrees with an independent method within 0.5%`, () => { const s = new Shot(P(name)); s.advance(t); near(s.T, reference(P(name), t, 20000), 0.005) })
  for (const { name, p } of PRESETS) it(`${name}: energy in minus energy out equals the change in stored energy within 0.1%`, () => {
    const s = new Shot(p); let t = 0, prev = s.now, sum = 0, thru = 0
    const each = (q: Shot) => { const r = rates(q.T, q.n, q.p), h = q.t - t; sum += (h * (prev.dWdt + r.dWdt)) / 2; thru += h * (r.conduction + r.xray); prev = r; t = q.t } // re-added from the recorded trace, not the solver's ledger
    for (let i = 0; i < 400 && !s.over && s.ending !== 'steady'; i++) s.advance(s.now.tau / 5, each)
    const scale = Math.max(s.W0, thru), dW = heatCapacity(s.n, p) * (s.T - p.T0), l = s.energy
    expect(Math.abs(sum - dW) / scale).toBeLessThan(1e-3); expect(Math.abs(l.heat + l.alpha - l.xray - l.conduction - dW) / scale).toBeLessThan(1e-3) })
})
describe('outcomes and controls', () => {
  it('each preset does what it is there to show', () => {
    const out = PRESETS.map(({ name, p }) => { const s = preview(p); console.log(`${name}: ${s.verdict} at ${s.t.toExponential(2)} s, T ${s.T.toFixed(3)} keV, fusion ${s.now.fusion.toExponential(2)} W, net ${s.now.net.toExponential(2)} W, wall ${(s.now.wallLoad / 1e6).toPrecision(3)} MW/m2, ${s.steps} steps`); return s.verdict })
    expect(out.slice(0, 4)).toEqual(['fizzle', 'net', 'net', 'radiative'])
  })
  it('SCRAM turns heating off and the plasma goes out', () => { const s = new Shot(P('The dream')); s.advance(1); s.scram(); s.advance(300); expect(s.ending).toBe('scram'); expect(s.p.heat).toBe(0) })
  it('dropping the field mid-shot breaks the beta limit', () => { const s = new Shot(P('The dream')); s.advance(1); s.adjust({ B: 1 }); expect(s.ending).toBe('beta') })
  it('heating off costs nothing and D-He3 makes no neutrons', () => { const p = { ...P('Honest try'), heat: 0, fuel: 'D-He3' as const }, r = rates(50, formationDensity(p), p); expect(r.neutrons).toBe(0); expect(r.net).toBeGreaterThan(0); void E })
})
