// "As hot as you like": the heat leak switched off, which nothing real can do. What then sets the temperature, how the wall
// answers, and what it would mean for a real machine and for whoever is standing next to it.
import { E, MU0, type Rates } from './power'
const SIGMA_T = 6.6524587e-29, C = 299792458, MEC2 = 510.999
/** Synchrotron power (W/m3): electrons circling in the field shine, and the hotter they are the more they lose. Exact when cold and when very hot, a smooth join between. None is taken as reabsorbed. tag: physics, simplified */
export const synchrotron = (ne: number, T: number, B: number) => { const th = T / MEC2; return (4 / 3) * SIGMA_T * C * ((B * B) / (2 * MU0)) * 3 * th * (1 + 4 * th) * ne }
export const TOP = 1e6 // keV. The sums stop here
export const degrees = (keV: number) => { const M = keV * 11.6045; return M >= 1e6 ? `${(M / 1e6).toPrecision(3)} trillion °C` : M >= 1000 ? `${(M / 1000).toPrecision(3)} billion °C` : `${M < 10 ? M.toFixed(1) : M.toFixed(0)} million °C` }
export const kev = (T: number) => (T >= 1e5 ? `${(T / 1e6).toPrecision(2)} GeV` : T >= 1000 ? `${(T / 1000).toPrecision(3)} MeV` : `${T.toPrecision(3)} keV`)
const STEPS: [number, string, string][] = [
  [0, 'Cooler than the middle of the Sun', 'Fusion has barely started.'],
  [1.35, 'Hotter than the middle of the Sun', 'The Sun gets by at this heat because it is enormous. A small machine needs about ten times more.'],
  [10, 'Where fusion machines aim', 'About 150 million degrees is the plan for ITER.'],
  [18, 'Hotter than ITER plans to run', 'Its goal is about 150 million degrees. A smaller machine has to run hotter to make up for its size.'],
  [45, 'Past the hottest tokamak plasma', 'JT-60U in Japan reached about 520 million degrees in 1996.'],
  [64, 'Too hot for its own good', 'Deuterium and tritium fuse best near here. Hotter only makes them miss each other.'],
  [100, 'Off the edge of the measurements', 'The fusion figures come from experiments up to this heat. From here they are held level, so treat them as guesses.'],
  [511, 'Light turns into antimatter', 'Real plasma would start making electrons and their antimatter twins, which would drain its heat. The model leaves that out.'],
  [8600, 'The heart of an exploding star', 'Atoms fall apart into loose protons and neutrons. There would be no fuel left to fuse.'],
  [170000, 'Hot enough to melt protons', 'Matter turns to quark soup. CERN manages it with a few atoms at a time, for less than a blink of a blink.'],
]
export const milestone = (T: number) => STEPS.filter(([t]) => T >= t).at(-1)!
/** The tungsten wall in plain words, by surface temperature (K). */
export function wallWords(K: number) {
  const c = `${Math.round(K - 273).toLocaleString('en')} °C`
  return K < 750 ? `Wall ${c}. No glow yet.` : K < 1360 ? `Wall ${c}, ${K < 1000 ? 'dull' : 'cherry'} red. Steel would have lost most of its strength.` : K < 1800 ? `Wall ${c}, orange. Copper has melted, and tungsten turns brittle near here.` : K < 2600 ? `Wall ${c}, yellow. Steel would be liquid by now.` : K < 3695 ? `Wall ${c}, near white. Tungsten melts at 3,422 °C.` : `Wall ${c}. Melting.`
}
/** Heat shining through the window onto the operator, W/m2: a glowing wall seen through a 0.83 m window from 2 m, with three tenths getting through the glass. tag: estimate */
export const onSuit = (K: number) => 0.3 * (0.83 ** 2 / (0.83 ** 2 + 4)) * 5.670374e-8 * Math.max(0, K ** 4 - 293 ** 4)
export function suitWords(q: number) { const k = q / 1000; return k < 0.15 ? 'You would not feel it.' : k < 1.5 ? `Like ${k < 0.7 ? 'weak' : 'full'} sunshine on your suit.` : k < 5 ? `${k.toFixed(1)} times full sunshine. Bare skin would hurt.` : k < 12.5 ? `${k.toFixed(0)} times full sunshine. Bare skin would blister in under a minute.` : k < 37.5 ? `${k.toFixed(0)} times full sunshine. Wood would catch fire.` : `${k.toFixed(0)} times full sunshine. Enough to wreck steel equipment, and your suit.` }
/** Seconds until neutrons deliver a deadly dose (8 Sv) 3 m away with nothing in between. About 5.2e-10 Sv cm2 for each 14 MeV neutron. tag: estimate */
export const deadly = (n: number) => 8 / ((n / (4 * Math.PI * 300 ** 2)) * 5.2e-10)
export function doseWords(r: Pick<Rates, 'neutrons'>) { const s = deadly(r.neutrons); if (!(s < 86400 * 7)) return ''; const t = s < 1 ? 'less than a second' : s < 120 ? `${s.toFixed(0)} seconds` : s < 7200 ? `${(s / 60).toFixed(0)} minutes` : `${(s / 3600).toFixed(0)} hours`; return `Without thick shielding, the neutrons would kill you in ${t}. A space suit stops almost none of them.` }
/** Colour of glowing metal at K kelvin, same sums as the reactor shader: true hue, brightness squeezed to fit a screen. */
export function glow(K: number): [number, number, number] { if (K < 650) return [0, 0, 0]; const x = Math.min(1, (K - 650) / 1050), b = 1 / K - 1 / 6500, v = 0.8 * x * x * (3 - 2 * x) + (0.55 * Math.max(0, K - 1700)) / 2000; return [v, v * Math.exp(-2573 * b), v * Math.exp(-7355 * b)] }
/** Ions circling wider than the plasma cannot be held by the field. */
export const holdWords = (r: Pick<Rates, 'rhoI'>, radius: number) => (r.rhoI > radius / 2 ? `The ions now swing in circles ${(r.rhoI * 200).toPrecision(2)} cm wide in a plasma ${(radius * 200).toPrecision(2)} cm wide. The field could not hold them. Watch them leave.` : '')
