import { describe, expect, it } from 'vitest'
import { BREACH, GLASS_PA, Wall, blast, coilStrain, gasPush, heliumGas, magnetEnergy, oxygen, quenchTemp } from '../src/physics/hazards'
import { PRESETS, Shot } from '../src/physics/power'
/** Run a preset to its end the way the desk does, feeding the wall. */
const run = (name: string) => { const p = PRESETS.find((q) => q.name === name)!.p, s = new Shot(p), w = new Wall(); let t = 0; for (let i = 0; i < 3000 && !s.over && s.ending !== 'steady'; i++) { s.advance(Math.max(s.now.tau, 1e-9) / 20); w.heat(s.now.wallLoad, s.t - t); t = s.t } if (s.ending === 'beta') w.burst(s.now.W / (2 * Math.PI * p.radius * p.length)); return { s, w } }
describe('hazards', () => {
  it('magnetic energy is field pressure times volume: 1 T in 1 m³ holds 398 kJ', () => expect(magnetEnergy(1, 1 / 3.75 / Math.sqrt(Math.PI), 1 - 2 / 3.75 / Math.sqrt(Math.PI))).toBeCloseTo(397887, -2))
  it('coils are safe across the normal range and burst between 30 and 40 T', () => { expect(coilStrain(20)).toBeLessThan(0.5); expect(coilStrain(30)).toBeLessThan(1); expect(coilStrain(40)).toBeGreaterThan(1) })
  it('more field leaves less room before a quench', () => { expect(quenchTemp(5)).toBeGreaterThan(quenchTemp(20)); expect(quenchTemp(35)).toBeGreaterThan(20) })
  it('10 MW/m² for 29 s melts bare tungsten, but a cooled wall survives it', () => { const w = new Wall(); w.heat(10e6, 1); expect(w.T).toBeGreaterThan(900); expect(w.T).toBeLessThan(1900); w.heat(10e6, 1000); expect(w.melted).toBe(0) })
  it('blast falls with distance and grows with energy', () => { expect(blast(1e8, 3)).toBeGreaterThan(blast(1e8, 6)); expect(blast(1e8)).toBeGreaterThan(blast(1e7)) })
  it('a small quench leaves the window whole, a power-station one breaks it', () => { expect(gasPush(magnetEnergy(5, 0.066, 1.24))).toBeLessThan(GLASS_PA); expect(gasPush(magnetEnergy(20, 1, 10))).toBeGreaterThan(GLASS_PA) })
  it('oxygen starts at 20.9% and falls as helium comes in', () => { expect(oxygen(0)).toBeCloseTo(20.9); expect(oxygen(heliumGas(1e7))).toBeLessThan(20.9) })
  it('only Send it breaches the wall', () => { const r = Object.fromEntries(PRESETS.map((p) => { const { s, w } = run(p.name); console.log(p.name, s.ending, 'wall', w.T.toFixed(0), 'K melted', (w.melted * 1e3).toPrecision(2), 'mm'); return [p.name, w.melted > BREACH] })); expect(r).toEqual({ 'Honest try': false, 'Big iron': false, 'The dream': false, 'Dirty vacuum': false, 'Send it': true }) })
})
