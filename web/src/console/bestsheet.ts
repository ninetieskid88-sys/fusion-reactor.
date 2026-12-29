// The "Most realistic" screen: tweak a design, then run it through everything our tested simulations and the measurements can say so far.
// Ions are followed live on the real code. The other checks use results from the big runs. It can rule a design out and never says one works.
import RealWorker from '../physics/real.worker?worker&inline'
import type { RealAsk, RealReply } from '../physics/real.worker'
import { IONS, answer, setup } from '../physics/real'
import { AMU, E, formationDensity, preview, rates, type Params } from '../physics/power'
import { PUSHED, RANGE, START, leaks, tip, type Best } from '../physics/best'
import { fromDial, power, showKnob, time, toDial } from './plant'
import type { Knob } from '../physics/limits'
const el = (tag: string, text = '', cls = '') => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e }
const sec = (s: number) => (Number.isFinite(s) ? time(s).join(' ') : 'forever'), times = (x: number) => (x >= 100 ? (+x.toPrecision(2)).toLocaleString('en') : x.toPrecision(2))
type Mark = 'bad' | 'close' | 'good' | 'wait'
export interface Step { name: string; mark: Mark; said: string; from: string }
export interface Verdict { title: string; why: string; mark: Mark; steps: Step[] }
const FUEL = { 'D-T': [2.5, 1, 1], 'D-D': [2, 1, 1], 'D-He3': [2.5, 1.5, 1.5] } as const
/** The 3D ring now being tested (experiment/tilt.py): 11 ion orbits from middle to skin, 3.2 times longer than wide, same electron and ion heat. */
export const RING: Params = { B: 5, radius: 0.066, length: 0.426, beta: 0.85, T0: 34, heat: 1e6, turbulence: 1, zeff: 1.2, fuel: 'D-T', overhead: 0, best: START }
/** Everything known about one design. kept is the share of live ions still inside, or null while they are still being followed. */
export function assess(p: Params & { best: Best }, kept: number | null): Verdict {
  const s = setup(p), n = formationDensity(p), r = rates(p.T0, n, p), [mass, charge, ePerIon] = FUEL[p.fuel], need = r.tauNeeded, orbit = s.swing
  const L = leaks({ T: p.T0, n, B: p.B, radius: p.radius, length: p.length, mass, charge, ePerIon, chiBumps: r.chiClassical }, p.best), w = L.swirls, lean = tip({ n, B: p.B, radius: p.radius, length: p.length, mass, orbit }), steps: Step[] = []
  const all = (own: number) => own * (1 + ePerIon), test = (hold: number): Mark => (hold < need / 2 ? 'bad' : hold < need * 2 ? 'close' : 'good'), short = (hold: number) => (hold < need ? `${times(need / hold)} times too short` : 'long enough')
  steps.push(kept === null ? { name: 'Do the ions stay in?', mark: 'wait', said: 'Following them now...', from: '' } : { name: 'Do the ions stay in?', mark: kept < 0.2 ? 'bad' : kept < 0.7 ? 'close' : 'good', said: `${(kept * 100).toFixed(0)}% still inside after ${sec(s.seconds)}`, from: `Live just now, ${IONS.toLocaleString('en')} ions` })
  steps.push({ name: 'Ions bumping into each other', mark: Number.isFinite(need) ? test(s.best) : 'bad', said: Number.isFinite(need) ? `Would hold ${sec(s.best)}, needs ${sec(need)}` : 'X-rays carry off more heat than goes in', from: 'Our tested sim, 9 of 9' })
  const hold = all(1 / Math.max(1e-30, 1 / L.ions - 1 / L.bumps))
  steps.push(w.grows ? { name: 'Swirls', mark: test(hold), said: `Would hold ${sec(hold)}, ${short(hold)}${p.best.push ? ` even with the push. That push needs about ${times(w.volts / 1000)} kV` : ''}`, from: `Our tested sim, 8 of 8${p.best.push ? ', push 8 of 8' : ''}${w.stretched ? '. Stretched past the settings it was tested at' : ''}` } : { name: 'Swirls', mark: 'good', said: 'The machine is too short for this kind to grow', from: 'Exact theory our sim matches. Straight field only, other kinds not checked' })
  const el2 = L.range.map((t) => (all(t) / ePerIon) as number), e: Mark = el2[1] < need / 2 ? 'bad' : el2[0] > need * 2 ? 'good' : 'close'
  steps.push({ name: 'Electrons', mark: e, said: `Would hold somewhere from ${sec(el2[0])} to ${sec(el2[1])}`, from: 'Estimate from a real machine, not a simulation' })
  steps.push({ name: 'Does it tip over?', mark: 'close', said: `Likely: a lean would grow 2.7 times every ${sec(lean)}`, from: 'Published sims of similar rings. Our practice runs tip at about this speed too' })
  const x = preview(p), end = x.verdict === 'net' ? `Heats and holds, ${power(x.now.net).join(' ')} net on paper` : x.verdict === 'held' ? 'Holds, but makes no net power' : x.verdict === 'beta' ? 'Pressure bursts the field' : x.verdict === 'radiative' ? 'X-rays cool it down' : 'Loses its heat and dies out'
  steps.push({ name: 'All the leaks together', mark: x.verdict === 'net' ? 'close' : x.verdict === 'held' ? 'close' : 'bad', said: `${end}. Holds heat ${sec(r.tau)}, needs ${sec(need)}`, from: 'Tipping is not counted here' })
  const [stay, bump, swirl] = steps, tested = [stay, bump, swirl].find((q) => q.mark === 'bad')
  const v = tested ? { title: 'Ruled out', mark: 'bad' as Mark, why: tested === stay ? 'The field cannot hold most of the ions. Try a stronger field or a bigger radius.' : tested === bump ? 'It loses heat too fast before any turbulence is counted. Try a bigger radius or hotter plasma.' : 'Swirls carry the heat out too fast. Try a shorter or wider machine, cooler electrons, or the push.' }
    : answer(s, kept ?? 1) === 'leaves' ? { title: 'Ruled out', mark: 'bad' as Mark, why: 'The field cannot hold most of the ions.' }
    : e === 'bad' ? { title: 'Probably ruled out', mark: 'bad' as Mark, why: 'It gets past our own sims, but electrons would leak the heat too fast if they behave as they did in a real machine.' }
    : steps[5].mark === 'bad' ? { title: 'Does not work at these settings', mark: 'bad' as Mark, why: x.verdict === 'beta' ? 'It heats up until its pressure beats the field. Try less heating or lower pressure.' : 'Each leak looks survivable alone, but together they win.' }
    : { title: 'Not ruled out yet', mark: 'close' as Mark, why: 'This is not a yes. Nothing tested so far stops it, but it may well tip over, and the real field shape and electrons are still untested.' }
  return kept === null && v.title !== 'Ruled out' ? { title: 'Following the ions...', mark: 'wait', why: 'The answer appears when they have finished.', steps } : { ...v, steps }
}
const KNOBS: [Knob, string][] = [['B', 'Field'], ['radius', 'Radius'], ['length', 'Length'], ['T0', 'Temperature'], ['beta', 'Pressure'], ['heat', 'Heating']]
export function bestSheet(now: () => Params, fire: (p: Params) => void, note: (t: string) => void) {
  const box = document.getElementById('best') as HTMLDialogElement, $ = (s: string) => box.querySelector<HTMLElement>(s)!
  let p: Params & { best: Best } = { ...RING, best: { ...START } }, kept: number | null = null, done = 0, ran: typeof p | null = null, worker: Worker | null = null, fail = ''
  const pull = [] as (() => void)[]
  const slide = (id: string, label: string, get: () => number, set: (v: number) => void, show: () => string) => {
    const l = el('label'), top = el('span', label), b = el('b'), i = el('input') as HTMLInputElement; Object.assign(i, { type: 'range', min: '0', max: '1000', step: '1', id: 'best-' + id }); top.append(b); l.append(top, i); $('.knobs').append(l)
    i.addEventListener('input', () => { set(+i.value / 1000); b.textContent = show(); i.setAttribute('aria-valuetext', show()); stale() }); pull.push(() => { i.value = String(Math.round(get() * 1000)); b.textContent = show(); i.setAttribute('aria-valuetext', show()) })
  }
  for (const [k, label] of KNOBS) slide(k, label, () => toDial(k, p[k]), (f) => (p = { ...p, [k]: fromDial(k, f) }), () => (k === 'beta' ? `${(p.beta * 100).toFixed(0)}% of the field's` : k === 'T0' ? `${showKnob(k, p.T0)}, ${Math.round(p.T0 * 11.6)} million °C` : showKnob(k, p[k])))
  const own = (k: 'te' | 'slope', label: string, show: () => string) => { const [a, b] = RANGE[k]; slide(k, label, () => (p.best[k] - a) / (b - a), (f) => (p = { ...p, best: { ...p.best, [k]: a + (b - a) * f } }), show) }
  own('te', 'Electron heat, against the ions', () => `${p.best.te.toFixed(2)} times`); own('slope', 'Heat falls away over', () => `${(p.best.slope * p.radius * 100).toPrecision(2)} cm`)
  const fuel = $('.fuel') as HTMLSelectElement, push = $('.push') as HTMLInputElement
  fuel.addEventListener('change', () => { p = { ...p, fuel: fuel.value as Params['fuel'] }; stale() }); push.addEventListener('change', () => { p = { ...p, best: { ...p.best, push: push.checked } }; stale() })
  const fill = () => { for (const f of pull) f(); fuel.value = p.fuel; push.checked = p.best.push }
  const stale = () => { box.classList.toggle('old', !!ran && JSON.stringify(ran) !== JSON.stringify(p)) }
  const take = (q: Params) => { const { sealed: _, ...r } = q; p = { ...r, turbulence: 1, best: { ...START, ...q.best } }; fill(); stale() }
  $('.desk').addEventListener('click', () => take(now())); $('.match').addEventListener('click', () => take(RING))
  $('.run').addEventListener('click', run); $('.shot').addEventListener('click', () => { box.close(); fire(p) })
  box.addEventListener('click', (e) => { if (e.target === box || (e.target as HTMLElement).dataset.close !== undefined) box.close() })
  function run() {
    ran = structuredClone(p); kept = null; done = 0; fail = ''; const s = setup(ran), me = ran; worker?.terminate(); worker = new RealWorker()
    worker.onmessage = ({ data: r }: MessageEvent<RealReply>) => {
      if (me !== ran) return; if (r.id === 'fail') fail = `The ion code could not start (${r.why}).`
      else if (r.id === 'shot') { done = r.done; if (r.done >= 1) { kept = r.kept; const v = assess(me, kept); note(`Most realistic: ${v.title}. ${v.steps.map((q) => `${q.name} ${q.said}`).join('; ')}`) } } draw()
    }
    worker.postMessage({ id: 'shot', k: s.k, vth: s.vth, seed: 1 } satisfies RealAsk); stale(); draw(); $('.answer').scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
  function draw() {
    const out = $('.answer'); out.hidden = !ran; if (!ran) return
    const v = assess(ran, kept), W = { bad: 'Fails', close: 'Unsure', good: 'Passes', wait: `${Math.round(done * 100)}%` }
    out.replaceChildren(el('h3', fail ? 'Stopped' : v.title, v.mark), el('p', fail || v.why), ...v.steps.map((q) => { const d = el('div', '', 'step'), t = el('div'); t.append(el('b', q.name), el('span', q.said), ...(q.from ? [el('small', q.from)] : [])); d.append(el('i', W[q.mark], q.mark), t); return d }), el('p', 'You have changed the settings since this run. Press Run it again.', 'was'))
  }
  fill()
  return { open: () => { if (now().best) take(now()); if (!box.open) box.showModal(); draw() }, run, take, get state() { return { p, kept, ran } } }
}
