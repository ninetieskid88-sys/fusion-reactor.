// The real model screen: your settings run on the real code, its official test results, and a test you can run yourself.
import type { CloudLink } from '../research/clouds'
import type { Params } from '../physics/power'
import { IONS, answer, setup, type Setup } from '../physics/real'
import type { RealAsk, RealReply } from '../physics/real.worker'
import RealWorker from '../physics/real.worker?worker&inline'
import { showKnob, time } from './plant'
const el = (tag: string, text = '', cls = '') => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e }
const sec = (s: number) => (Number.isFinite(s) ? time(s).join(' ') : 'forever'), pc = (v: number, d = 0) => `${(100 * v).toFixed(d)}%`
const SAYS = { no: ['Ruled out', 'Even with no turbulence at all, it loses its heat too fast. Taming turbulence cannot save it at these settings.'], close: ['Too close to call', 'With no turbulence at all it would land near the line. The field shape here is simplified, so this could go either way. Any real turbulence would sink it.'], leaves: ['Most ions leave', 'The field cannot hold most of these ions. It needs a stronger field or a bigger radius.'], maybe: ['Not ruled out', 'It could hold its heat if turbulence and electrons leaked next to nothing. The real model cannot test those yet, so this is not a yes.'] } as const
export function realSheet(link: CloudLink, now: () => Params, note: (t: string) => void) {
  const box = document.getElementById('real') as HTMLDialogElement, $ = (s: string) => box.querySelector<HTMLElement>(s)!
  let worker: Worker | null = null, job: { name: string; p: Params; s: Setup; kept: number; done: number } | null = null, leak: Extract<RealReply, { id: 'leak' }> | null = null, testing = 0, said = '', was = ''
  const ask = (a: RealAsk) => {
    if (!worker) { worker = new RealWorker(); worker.onmessage = ({ data: r }: MessageEvent<RealReply>) => {
      if (r.id === 'fail') { said = `The real model could not start (${r.why}).`; testing = 0; job = null }
      else if (r.id === 'leak') { if (testing) leak = r }
      else if (job) { job.kept = r.kept; job.done = r.done; if (r.done >= 1) note(`Real model, ${job.name}: ${SAYS[answer(job.s, r.kept)][0]}. ${pc(r.kept)} of ions stayed. Best possible hold ${sec(job.s.best)}, needs ${sec(job.s.needed)}`) }
      draw() } }
    worker.postMessage(a)
  }
  /** Run one design. A shot fired at the desk comes here by itself. */
  function run(p: Params, name: string) { testing = 0; said = ''; const s = setup(p); job = { name, p: { ...p }, s, kept: 1, done: 0 }; ask({ id: 'shot', k: s.k, vth: s.vth, seed: 1 }); draw() }
  $('.mine').addEventListener('click', () => run(now(), 'the settings on the desk'))
  $('.points').append(...[5, 10, 20, 40].map((x) => { const b = el('button', `x = ${x}`); b.dataset.x = String(x); b.addEventListener('click', () => { if (testing === x) { testing = 0; ask({ id: 'stop' }) } else { if (job && job.done < 1) job = null; testing = x; leak = null; ask({ id: 'leak', x, seed: (Math.random() * 2 ** 31) | 0 }) } draw() }); return b }))
  box.addEventListener('click', (e) => { if (e.target === box || (e.target as HTMLElement).dataset.close !== undefined) box.close() })
  box.addEventListener('close', () => { if (testing) { testing = 0; ask({ id: 'stop' }) } })
  const row = (a: string, b: string, cls = '') => { const d = el('div', '', 'row'); d.append(el('span', a), el('b', b, cls)); return d }
  function draw() {
    if (!box.open) return
    const out = $('.answer'); out.hidden = !job && !said
    if (said) out.replaceChildren(el('p', said))
    else if (job) {
      const { s, p, kept, done } = job, a = answer(s, kept), busy = done < 1
      out.replaceChildren(el('h3', busy ? `Following ${IONS.toLocaleString('en')} ions... ${pc(done)}` : SAYS[a][0], busy ? '' : a), ...(busy ? [] : [el('p', SAYS[a][1])]),
        row('Ions still inside', `${pc(kept)} after ${sec(s.seconds * done)}`), row('Ions swing in circles', `${(s.swing * 200).toPrecision(2)} cm wide, in a plasma ${(p.radius * 200).toPrecision(2)} cm wide`),
        row('Longest it could hold heat', sec(s.best), a === 'no' ? 'bad' : a === 'maybe' ? 'good' : ''), row('It needs', sec(s.needed)), row('Toy model says', `${sec(s.toy)} with turbulence ${p.turbulence.toFixed(2)}`),
        el('small', `${job.name[0].toUpperCase()}${job.name.slice(1)}: ${p.fuel}, ${showKnob('B', p.B)}, radius ${showKnob('radius', p.radius)}, length ${showKnob('length', p.length)}, ${p.T0.toPrecision(3)} keV.`))
    }
    const t = $('.try'); for (const b of box.querySelectorAll<HTMLElement>('.points button')) b.setAttribute('aria-pressed', String(testing === +b.dataset.x!))
    t.textContent = leak ? `${leak.off >= 0 ? '+' : '−'}${pc(Math.abs(leak.off), 1)} from the exact answer, give or take ${pc(leak.give, 1)}. ${leak.ions.toLocaleString('en')} ions so far.${testing ? ' Press again to stop.' : ''}` : testing ? 'Starting...' : 'Pick one. It gets closer the longer it runs. This uses quicker settings than the official tests, so expect it to settle within about 3%.'
    const r = link.runs.find((q) => q.id.endsWith('-tight')), sig = r?.id ?? 'none'; if (sig === was) return; was = sig
    const ok = r ? r.tests.filter((q) => q.ok).length : 0; $('.marks').replaceChildren(el('p', r ? `${r.passed ? 'Passed' : 'Not passed'}: ${ok} of ${r.tests.length}, with ${r.ions.toLocaleString('en')} simulated ions. The pass marks were locked before the run.` : 'No results here yet. Press Pull clouds to fetch the latest.', r ? (r.passed ? 'pass' : 'fail') : ''))
    for (const q of r?.tests ?? []) { const d = el('p', '', q.ok ? 'pass' : 'fail'); d.append(el('b', q.ok ? 'Pass' : 'Fail'), document.createTextNode(` ${q.name}: ${q.result}`)); $('.marks').append(d) }
  }
  return { open: () => { if (!box.open) box.showModal(); was = ''; draw() }, draw, run, get state() { return { job, leak, said } } }
}
