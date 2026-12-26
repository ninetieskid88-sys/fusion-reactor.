// The full auto screen: switch, map of what has been found, the most promising designs and the history log.
import type { Auto } from '../research/auto'
import { homely, lists, slower, type Batch, type Trial } from '../research/campaign'
import type { Params } from '../physics/power'
import { power, showKnob, time } from './plant'
const COL = { 'D-T': '#3987e5', 'D-He3': '#d95926', 'D-D': '#199e70' } as Record<string, string>
const FUEL = { 'D-T': 'deuterium and tritium', 'D-He3': 'deuterium and helium-3', 'D-D': 'deuterium only' } as Record<string, string>
const el = (tag: string, text = '', cls = '') => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e }
const svg = (tag: string, a: Record<string, string | number>, text = '') => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in a) e.setAttribute(k, String(a[k])); if (text) e.textContent = text; return e }
const n = (v: number) => Math.round(v).toLocaleString('en'), pw = (v: number) => power(v).join(' '), cm = (p: Params) => { const w = p.radius * 200; return w >= 100 ? `${(w / 100).toPrecision(2)} m` : `${w.toPrecision(2)} cm` }
const when = (t: number) => { const d = new Date(t); return `${d.getDate()} ${d.toLocaleString('en', { month: 'short' })} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
const key = (t: Trial) => `${t.p.fuel}${t.p.radius}${t.p.B}`

export function autoSheet(auto: Auto, watch: (p: Params) => void) {
  const box = document.getElementById('auto') as HTMLDialogElement, $ = (s: string) => box.querySelector<HTMLElement>(s)!
  let tab: 'best' | 'log' = 'best', picked = '', drawn = '', shown = 8, logs = 12; const open = new Set<string>()
  const go = $('.go') as HTMLButtonElement; go.addEventListener('click', () => { if (auto.on) auto.stop(); else auto.start() })
  box.addEventListener('click', (e) => { const t = e.target as HTMLElement; if (e.target === box || t.dataset.close !== undefined) box.close(); if (t.dataset.tab) { tab = t.dataset.tab as typeof tab; drawn = ''; draw() } })
  const watchKey = (t: Trial) => { const b = el('button', 'Watch'); b.setAttribute('aria-label', `Watch this experiment: ${t.p.fuel}, ${cm(t.p)} wide`); b.addEventListener('click', () => { box.close(); watch(t.p) }); return b }
  const card = (t: Trial, i: number, sturdy?: number) => {
    const d = el('div', '', 'run' + (picked === key(t) ? ' on' : '')); d.id = 'run' + key(t); const m = el('div')
    const h = el('b', `${i ? i + '. ' : ''}${cm(t.p)} wide, ${t.p.length.toPrecision(2)} m long`); const dot = el('i'); dot.style.background = COL[t.p.fuel] ?? '#999'; h.prepend(dot)
    m.append(h, el('p', t.ok ? `Works if heat leaks ${slower(t.leak)} slower than normal. Makes ${pw(t.net)} to spare.` : `${t.why}. ${t.net > 0 ? '' : 'Made no spare power. '}Heat leaked ${t.leak > 0.95 ? 'at the normal rate' : slower(t.leak) + ' slower than normal'}.`))
    m.append(el('small', `${FUEL[t.p.fuel] ?? t.p.fuel}, ${showKnob('B', t.p.B)}, ${t.T.toPrecision(3)} keV, ${pw(t.p.heat)} heating, holds heat ${time(t.tau).join(' ')}, wall ${(t.wall / 1e6).toPrecision(2)} and neutrons ${(t.neutron / 1e6).toPrecision(2)} MW/m²${sturdy ? `, survived ${Math.round(sturdy * 24)} of 24 checks with wrong settings` : ''}`))
    d.append(m, watchKey(t)); return d
  }
  function map(all: Trial[]) {
    const slim = innerWidth < 480, W = slim ? 400 : 660, H = slim ? 290 : 270, L = 62, R = 14, T = 22, B = 44, s = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Each dot is the best design found at one size. Lower is easier to achieve.' })
    const lo = Math.min(4, ...all.map((t) => t.p.radius * 200)), hi = 200, top = Math.max(1000, ...all.map((t) => 1 / t.leak)) * 1.3
    const x = (w: number) => L + ((W - L - R) * Math.log(w / lo)) / Math.log(hi / lo), y = (f: number) => T + (H - T - B) * (1 - Math.log(f) / Math.log(top))
    s.append(svg('rect', { x: L, y: T, width: x(80) - L, height: H - T - B, fill: '#18232a' }), svg('text', { x: L + 10, y: H - B - 12, class: 'ax' }, 'Fits a double garage'))
    for (const f of [1, 10, 100, 1000, 10000, 100000].filter((f) => f <= top)) { s.append(svg('line', { x1: L, x2: W - R, y1: y(f), y2: y(f), stroke: f === 1 ? '#7fe3a8' : '#26323a', 'stroke-width': f === 1 ? 2 : 1 }), svg('text', { x: L - 8, y: y(f) + 5, class: 'ax', 'text-anchor': 'end' }, f === 1 ? 'normal' : `${f >= 1000 ? f / 1000 + 'k' : f}×`)) }
    for (const w of (slim ? [5, 20, 50, 200] : [5, 10, 20, 50, 100, 200]).filter((w) => w >= lo)) s.append(svg('text', { x: x(w), y: H - B + 20, class: 'ax', 'text-anchor': w === 200 ? 'end' : 'middle' }, w >= 100 ? `${w / 100} m` : `${w} cm`))
    s.append(svg('text', { x: L, y: 14, class: 'ax' }, 'How much slower heat must leak than normal'), svg('text', { x: (L + W) / 2, y: H - 4, class: 'ax', 'text-anchor': 'middle' }, 'Width of the plasma'))
    for (const t of all) { const on = picked === key(t), g = svg('g', { class: 'dot', tabindex: 0, role: 'button', 'aria-label': `${t.p.fuel}, ${cm(t.p)} wide, ${slower(t.leak)} slower than normal` }) as SVGGElement, X = x(t.p.radius * 200), Y = y(1 / t.leak)
      g.append(svg('circle', { cx: X, cy: Y, r: 20, fill: 'transparent' }), svg('circle', { cx: X, cy: Y, r: on ? 9 : 6, fill: COL[t.p.fuel] ?? '#999', stroke: on ? '#fff' : '#0e1417', 'stroke-width': 2 })); g.append(svg('title', {}, `${t.p.fuel}, ${cm(t.p)} wide: ${slower(t.leak)} slower`))
      const pick = () => { picked = key(t); shown = 99; tab = 'best'; drawn = ''; draw(); document.getElementById('run' + picked)?.scrollIntoView({ block: 'nearest' }) }; g.addEventListener('click', pick); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); pick() } }); s.append(g) }
    return s
  }
  const more = (label: string, f: () => void) => { const b = el('button', label, 'full'); b.addEventListener('click', () => { f(); drawn = ''; draw() }); return b }
  function best(body: HTMLElement) {
    const l = lists(auto.all), part = (title: string, note: string, list: Trial[]) => { body.append(el('h3', title)); if (note) body.append(el('p', note)); list.slice(0, shown).forEach((t, i) => body.append(card(t, i + 1, (t as { sturdy?: number }).sturdy))); if (list.length > shown) body.append(more(`Show all ${list.length}`, () => (shown = 99))) }
    part('House-size', l.home.length ? '' : 'None works at anything close to normal heat leakage yet. That is the honest answer so far.', l.home)
    if (l.hypo.length) part('House-size, hypothetical', 'These need heat to leak at least ten times slower than normal. Nobody has shown that at this size.', l.hypo)
    if (l.large.length) part('Too big for a garage', '', l.large)
  }
  function history(body: HTMLElement) {
    for (const b of auto.log.slice(0, logs)) {
      const id = b.where + b.n, d = el('details') as HTMLDetailsElement, s = el('summary'), t = el('div'); d.open = open.has(id); d.addEventListener('toggle', () => { if (d.open) { open.add(id); fill() } else open.delete(id) })
      t.append(el('b', `${when(b.at)}, ${{ cloud: 'Claude cloud', github: 'GitHub', kaggle: 'Kaggle', page: 'this device' }[b.where]}`), el('small', `${n(b.fired)} experiments, ${n(b.passed)} made net power${b.news.length ? `, ${b.news.length === 8 || b.news.length === 10 ? b.news.length + ' or more' : b.news.length} better designs` : ', nothing better'}`)); s.append(t); d.append(s)
      const fill = () => { if (d.childElementCount > 1) return; for (const q of b.news) d.append(el('p', q)); d.append(el('h4', 'Some of what it tried, failures included')); b.sample.slice(0, 16).forEach((q) => d.append(card(q, 0))) }
      if (d.open) fill(); body.append(d)
    }
    if (!auto.log.length) body.append(el('p', 'Nothing yet. Press Start to run some.')); if (auto.log.length > logs) body.append(more('Show older', () => (logs += 20)))
  }
  function draw() {
    if (!box.open) return
    const all = auto.all, l = lists(all), top = [...l.home, ...l.hypo][0]
    go.textContent = auto.on ? 'Stop' : 'Start on this device'; go.className = 'go hot' + (auto.on ? '' : ' go'); $('.count').textContent = n(auto.fired)
    $('.rate').textContent = auto.on ? `${n(auto.speed)} a second on this device` : `${n(auto.mine.fired)} on this device`; $('.cloud').textContent = `Clouds: ${n(auto.cloud.fired + auto.others.reduce((a, o) => a + o.campaign.fired, 0))}, last ran ${when(Math.max(auto.cloud.at, ...auto.others.map((o) => o.campaign.at)))}`
    $('.head').textContent = top ? `The best house-size design still needs heat to leak ${slower(top.leak)} slower than normal.` : 'No house-size design has made net power yet.'
    for (const b of box.querySelectorAll<HTMLElement>('[data-tab]')) b.setAttribute('aria-pressed', String(b.dataset.tab === tab))
    const sig = `${tab}${shown}${logs}${picked}${Object.values(all.cells).reduce((a, t) => a + t.score, 0)}${tab === 'log' ? auto.log.map((b) => b.fired).join() : ''}`; if (sig === drawn) return; drawn = sig // leave the lists alone unless they changed
    const y = box.scrollTop, body = $('.body'); $('.map').replaceChildren(map([...l.home, ...l.hypo, ...l.large])); body.replaceChildren(); if (tab === 'best') best(body); else history(body); box.scrollTop = y
  }
  return { open: () => { if (!box.open) box.showModal(); draw() }, draw, tab: (t: typeof tab) => { tab = t; drawn = ''; draw() } }
}
export const about = (p: Params) => `${p.fuel}, ${cm(p)} wide${homely(p) ? '' : ', too big for a garage'}`
export type { Batch }
