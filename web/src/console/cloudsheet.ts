// The clouds screen: one button that pulls from every cloud, what each has done, and the detailed simulation results.
import type { Auto } from '../research/auto'
import { RUNS_PAGE, type CloudLink, type Name, type Run } from '../research/clouds'
const el = (tag: string, text = '', cls = '') => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e }
const n = (v: number) => Math.round(v).toLocaleString('en'), when = (t: string | number) => { const d = new Date(t); return Number.isNaN(+d) || !+d ? 'never' : `${d.getDate()} ${d.toLocaleString('en', { month: 'short' })} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
const TITLE: Record<Name, string> = { claude: 'Claude cloud', github: 'GitHub', kaggle: 'Kaggle' }
export function cloudSheet(link: CloudLink, auto: Auto) {
  const box = document.getElementById('clouds') as HTMLDialogElement, $ = (s: string) => box.querySelector<HTMLElement>(s)!; let was = ''
  const go = $('.go') as HTMLButtonElement; go.addEventListener('click', () => void link.pull())
  box.addEventListener('click', (e) => { if (e.target === box || (e.target as HTMLElement).dataset.close !== undefined) box.close() })
  const row = (name: Name) => {
    const c = link.data?.clouds[name], runs = link.runs.filter((r) => r.where === name), d = el('div', '', 'cloud'), fired = name === 'claude' ? auto.cloud.fired : c?.campaign?.fired ?? 0
    const last = Math.max(name === 'claude' ? auto.cloud.at : 0, Date.parse(c?.at ?? '') || 0, ...runs.map((r) => Date.parse(r.date))), on = last > 0, state = !on ? 'off' : c && !c.ok ? 'bad' : 'ok'
    const head = el('b', TITLE[name]); head.append(el('i', state === 'ok' ? 'Working' : state === 'bad' ? 'Had a problem' : name === 'github' ? 'Not pulled yet' : 'Not set up', state)); d.append(head)
    d.append(el('p', on ? `${n(fired)} quick experiments, ${runs.filter((r) => r.tests.length).length} detailed simulation ${runs.filter((r) => r.tests.length).length === 1 ? 'set' : 'sets'}. Last result ${when(last)}.` : name === 'kaggle' ? 'Free graphics cards for the big simulations. Needs your Kaggle token once.' : 'Runs experiments every day for free. Press the button to fetch them.')); if (c?.note) d.append(el('small', c.note)); return d
  }
  const result = (r: Run) => {
    const d = el('details'), s = el('summary'), t = el('div'), ok = r.tests.filter((x) => x.ok).length; t.append(el('b', r.tests.length ? `${r.title} ${ok === r.tests.length ? 'Yes' : 'Not yet'}` : r.title), el('small', `${TITLE[r.where]}, ${when(r.date)}, ${n(r.ions)} simulated ions. ${r.tests.length ? `Passed ${ok} of ${r.tests.length} tests. ` : ''}Evidence level ${r.evidence_level}.`)); s.append(t); d.append(s); if (r.finding) d.append(el('p', r.passed || r.finding.startsWith('No answer') ? r.finding : `No answer yet, because not every check passed. For the record: ${r.finding}`, 'finding')); if (r.note) d.append(el('p', r.note))
    for (const x of r.tests) { const p = el('p', '', x.ok ? 'pass' : 'fail'); p.append(el('b', x.ok ? 'Pass' : 'Fail'), document.createTextNode(` ${x.name}: ${x.result}`)); d.append(p) }
    if (r.kept !== undefined) d.append(el('p', `${Math.round(r.kept * 100)}% of the ions were still inside after ${(r.microseconds ?? 0).toPrecision(2)} millionths of a second. The rest started on paths that lead out.`)); return d
  }
  function draw() {
    if (!box.open) return
    go.disabled = link.busy; go.textContent = link.busy ? 'Pulling...' : 'Pull from all clouds'; $('.said').textContent = link.said || (link.data ? `Results from GitHub saved ${when(link.data.updated)}.` : 'Press the button to fetch the latest.')
    const sig = JSON.stringify([link.data?.updated, link.runs.map((r) => r.id), auto.cloud.fired]); if (sig === was) return; was = sig
    $('.list').replaceChildren(...(['claude', 'github', 'kaggle'] as Name[]).map(row)); const a = el('a', 'See the GitHub computer at work') as HTMLAnchorElement; a.href = RUNS_PAGE; a.target = '_blank'; a.rel = 'noopener'; $('.list').append(a)
    const T = link.runs.find((r) => r.targets)?.targets, f = $('.finding'); f.hidden = !T
    if (T) f.textContent = `What it means so far: in this reactor's real shape, heat has a shorter way out, so it must leak ${(T.cylinder / T.frc).toFixed(1)} times slower than we first thought. For the design we test against, ions bumping into each other leak about ${(T.ion_classical / T.frc).toFixed(1)} times the new limit, even with no turbulence at all. This is a rough estimate.`
    $('.runs').replaceChildren(...link.runs.map(result)); if (!link.runs.length) $('.runs').append(el('p', 'No detailed simulations yet.'))
  }
  return { open: () => { if (!box.open) box.showModal(); was = ''; draw() }, draw }
}
