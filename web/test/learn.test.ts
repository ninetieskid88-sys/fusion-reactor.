import { expect, test } from 'vitest'
declare const process: { env: Record<string, string | undefined> }
import { PRESETS, Shot, type Params } from '../src/physics/power'
import { expect as foresee, learn, nextIdea, type Past } from '../src/research/learn'
import { claimed, read } from '../src/research/feed'
function run(p: Params): Past { const s = new Shot(p), first = s.now, recs = [{ now: first, field: p.B }]; let i = 0; while (!s.over && s.ending !== 'steady' && i++ < 400) { s.advance(s.now.tau * 0.1); recs.push({ now: s.now, field: p.B }) } return { p, first, recs, verdict: s.verdict } }

test.each([1, 0.02])('it learns from each shot at leakage setting %d', (turb) => {
  const start = { ...PRESETS[0].p, turbulence: turb }, shots: Past[] = [run(start)], errors: number[] = [], nets: number[] = []
  for (let i = 0; i < 10; i++) {
    const idea = nextIdea(shots, start), guess = foresee(learn(shots)!, idea.p), real = run(idea.p)
    errors.push(Math.abs(Math.log(guess.tau / real.first.tau))); nets.push(real.verdict === 'net' ? real.recs.at(-1)!.now.net : 0); shots.push(real)
    expect(idea.p.turbulence).toBe(turb) // it may never help itself to less leakage
    if (process.env.SHOW) console.log(i + 1, real.verdict, `B ${idea.p.B.toFixed(1)} a ${idea.p.radius.toFixed(3)} T ${idea.p.T0.toFixed(1)}`, 'hold', real.first.tau.toExponential(2), 'guess off by', ((Math.exp(errors[i]) - 1) * 100).toFixed(0) + '%', 'net', nets[i].toExponential(1), idea.why)
  }
  const typical = [...errors.slice(-5)].sort((a, b) => a - b)[2]; expect(typical).toBeLessThan(0.15); expect(typical).toBeLessThan(Math.min(errors[0], errors[1]) / 2) // the usual guess; a bold jump can still miss by more
  if (turb < 1) expect(Math.max(...nets)).toBeGreaterThan(0)
  else { const l = learn(shots)!; expect(Math.abs(l.k[0] + 2)).toBeLessThan(0.3); expect(Math.abs(l.k[1] + 1)).toBeLessThan(0.3) } // the law hidden in the live model: leakage ~ T^1.5 / (B^2 a)
}, 20000)
test('a control that was never varied teaches nothing', () => { const l = learn([run(PRESETS[0].p)])!; expect(l.tested).toEqual([false, false, true, false]); expect(l.k[1]).toBe(0) })
test('finds claimed plasma durations in abstracts', () => {
  expect(claimed('The device sustained plasma in steady state up to ∼40 ms with beams. Other text.').seconds).toBeCloseTo(0.04)
  expect(claimed('A long-pulse discharge lasting 1,337 s was achieved.').seconds).toBe(1337)
  expect(claimed('ITER will sustain pulses of 400 s. The design aims to reach 3000 s pulses.').seconds).toBe(0)
  expect(claimed('An energy confinement time of 2 s was achieved in the discharge.').seconds).toBe(0)
  expect(claimed('A flux of 10 m−2 s−1 was reached during a discharge with 5 s−1 rate.').seconds).toBe(0)
})
test('self-published archives are left out', () => { const w = (doi: string) => ({ title: 'x', publication_date: '2026-01-01', doi }); expect(read([w('https://doi.org/10.5281/zenodo.1'), w('https://doi.org/10.1088/1')], 'frc').length).toBe(1) })
