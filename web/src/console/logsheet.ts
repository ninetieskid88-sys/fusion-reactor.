// The lab book screen: totals, every shot with an honest label, and a copy button for a spreadsheet.
import { badge, table, type Entry, type Logbook } from '../research/logbook'
import { power, showKnob, time } from './plant'
const el = (tag: string, text = '', cls = '') => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e }
const RESULT: Record<string, string> = { net: 'Net power', held: 'Held steady', fizzle: 'Heat leaked away', radiative: 'Lost its heat as X-rays', beta: 'Burst out of the magnets', scram: 'Stopped by SCRAM' }
const pw = (v: unknown) => (typeof v === 'number' ? power(v).join(' ') : '?'), sec = (v: unknown) => (typeof v === 'number' ? time(v).join(' ') : '?')
const when = (t: string) => new Date(t).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
export function logSheet(book: Logbook) {
  const box = document.getElementById('logbook') as HTMLDialogElement, $ = (s: string) => box.querySelector<HTMLElement>(s)!; let was = '', most = 30
  box.addEventListener('click', (e) => { if (e.target === box || (e.target as HTMLElement).dataset.close !== undefined) box.close() })
  $('.copy').addEventListener('click', async () => { const b = $('.copy'); try { await navigator.clipboard.writeText(table(book.all)); b.textContent = 'Copied. Paste into a spreadsheet' } catch { b.textContent = 'Copying was blocked here' } setTimeout(() => (b.textContent = 'Copy every shot'), 4000) })
  const row = (e: Entry) => {
    const p = e.settings, d = el('details'), s = el('summary'), t = el('div'), h = el('b', `Shot ${e.shot}: ${e.running ? 'running now' : RESULT[e.verdict] ?? e.verdict}`); h.append(el('i', badge(e), badge(e) === 'Worth a look' ? 'model' : e.kind === 'model' ? 'plain' : e.kind)); t.append(h, el('small', `${when(e.date)}, ${e.name}. ${e.bestNet === null ? `Lasted ${sec(e.held)}, never held steady.` : `Held for ${sec(e.held)}, ${pw(e.bestNet)} net.`}${e.device === book.device ? '' : ' Another device.'}${e.removed ? ' Deleted from the desk.' : ''}`)); s.append(t); d.append(s)
    for (const w of e.why) d.append(el('p', w))
    d.append(el('p', `Settings: ${showKnob('B', p.B)}, ${showKnob('radius', p.radius)} radius, ${showKnob('length', p.length)} long, ${pw(p.heat)} heating, ${p.best ? 'leaks from tested sims' : `turbulence ${+p.turbulence.toPrecision(3)}`}, ${p.fuel}.`))
    d.append(el('p', `Results: peak ${typeof e.peakT === 'number' ? e.peakT.toPrecision(3) : '?'} keV${e.bestNet !== null && typeof e.bestQ === 'number' ? `, best Q ${e.bestQ.toPrecision(3)}` : ''}${e.bestFusion === null ? '' : `, fusion ${pw(e.bestFusion)}`}${typeof e.leakVsClassical === 'number' ? `, heat leaked ${(+e.leakVsClassical.toPrecision(2)).toLocaleString('en')} times the least physics allows` : ''}.`)); return d
  }
  function draw() {
    if (!box.open) return
    const all = book.all, net = all.filter((e) => (e.bestNet ?? 0) > 0), real = net.filter((e) => e.kind === 'model')
    $('.where').textContent = book.state === 'joined' ? (book.waiting ? `Saving ${book.waiting} more.` : 'All saved. Claude can read these when you ask.') : book.state === 'stuck' ? 'Could not save to the shared book just now. Trying again soon. Nothing is lost from this device.' : 'Saved on this device only. Open the page on claude.ai to share it with Claude.'
    const sig = JSON.stringify([most, all.map((e) => [e.device, e.shot, e.verdict, e.running && Math.floor(e.watched / 5), e.removed])]); if (sig === was) return; was = sig
    $('.sum').replaceChildren(...([[all.length, 'shots'], [net.length, 'made net power'], [real.length, 'of those worth a look']] as [number, string][]).map(([n, l]) => { const d = el('div'); d.append(el('b', String(n)), document.createTextNode(l)); return d }))
    const open = new Set([...box.querySelectorAll('details')].map((d, i) => (d.open ? i : -1))); $('.shots').replaceChildren(...all.slice(0, most).map((e, i) => { const r = row(e) as HTMLDetailsElement; r.open = open.has(i); return r }))
    if (!all.length) $('.shots').append(el('p', 'No shots yet. Go and fire one.')); if (all.length > most) { const b = el('button', 'Show more', 'wide'); b.addEventListener('click', () => { most += 50; draw() }); $('.shots').append(b) }
  }
  return { open: () => { if (!box.open) box.showModal(); was = ''; draw() }, draw }
}
