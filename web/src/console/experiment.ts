// The experiment monitor: every number, the graphs, the shot history and the replay controls.
import { degrees, kev } from '../physics/hot'
import { drawStart } from './startup'
import { PRESETS } from '../physics/power'
import { power, showKnob, slowed, time, verdictText, type Plant } from './plant'
import { NAMES, learn } from '../research/learn'
import type { Research } from '../research/feed'
import { CHECKED, GAIN } from '../research/records'
import { duration, heldQ, netIs, type Archive, type Rec, type ShotRecord, type View } from './recorder'
type G = CanvasRenderingContext2D
const F = '"Barlow","DIN Alternate","Roboto","Segoe UI",system-ui,sans-serif'
const INK = '#eef3f5', DIM = '#93a1a8', LINE = '#263036', BG = '#090d0f', PANEL = '#12191d', HOT = '#ff5c9d', ICE = '#8fd0ff', AMBER = '#ffb648', GOOD = '#7fe3a8', BAD = '#ff7a6a'
const SX = 460, BAR = { x: SX + 30, y: 868, w: 1080, h: 26 }
const PAGES = [['now', 'Numbers'], ['graphs', 'Graphs'], ['list', 'Shots'], ['records', 'Records'], ['learned', 'Learned'], ['papers', 'Papers']] as const
const sci = (v: number) => { const [m, e] = v.toExponential(1).split('e'); return `${m}×10${[...String(+e)].map((c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c])).join('')}` }
type Hit = { x: number; y: number; w: number; h: number; id: string }
const word = (s: ShotRecord) => ({ fizzle: 'Heat leak', radiative: 'Radiative', beta: 'Beta limit', scram: 'SCRAM', net: 'Net power', held: 'Held', running: 'Burning', steady: 'Steady' })[s.verdict]
const tone = (s: ShotRecord) => (s.verdict === 'net' ? GOOD : s.verdict === 'held' || s.verdict === 'scram' || s.verdict === 'running' ? INK : AMBER)

export class ExperimentMonitor {
  /** Showing the start-up board until a shot is picked or fired. */
  boot = false
  private hits: Hit[] = []; scroll = 0; page: 'shots' | 'research' = 'shots'; from = 0; big: (typeof PAGES)[number][0] = 'now'; graph = 0; private k = 1; private sure = 0
  private put(g: G, s: string, x: number, y: number, px: number, c = INK, a: CanvasTextAlign = 'left', w = 600, max?: number) { g.font = `${w} ${px}px ${F}`; g.textAlign = a; g.textBaseline = 'alphabetic'; g.fillStyle = c; g.fillText(s, x, y, max) }
  private key(g: G, id: string, s: string, x: number, y: number, w: number, h: number, on = false, off = false) {
    g.fillStyle = on ? '#dfe7ea' : '#1c272d'; g.beginPath(); g.roundRect(x, y, w, h, 10); g.fill(); const c = on ? '#0a0e10' : off ? '#4b575e' : INK, cx = x + w / 2, cy = y + h / 2; g.fillStyle = c
    const tri = (dx: number, d: number, k = 13) => { g.beginPath(); g.moveTo(cx + dx - d * k, cy - k * 1.2); g.lineTo(cx + dx + d * k, cy); g.lineTo(cx + dx - d * k, cy + k * 1.2); g.fill() }, bar = (dx: number) => g.fillRect(cx + dx - 4, cy - 16, 8, 32)
    if (s === '>') tri(2, 1, 17); else if (s === '||') { bar(-9); bar(9) } else if (s === '>>') { tri(-13, 1); tri(13, 1) } else if (s === '<<') { tri(-13, -1); tri(13, -1) } else if (s === '|<') { bar(-15); tri(6, -1) } else if (s === '>|') { bar(15); tri(-6, 1) } else this.put(g, s, cx, cy + 11, 31, c, 'center', 600, w - 16)
    if (!off) this.hits.push({ x, y, w, h, id })
  }
  private chart(g: G, x: number, y: number, w: number, h: number, title: string, s: ShotRecord, r: Rec, lines: { f: (r: Rec) => number; c: string; name?: string }[], o: { log?: boolean; fmt: (v: number) => string }) {
    g.fillStyle = PANEL; g.beginPath(); g.roundRect(x, y, w, h, 12); g.fill(); this.put(g, title, x + 20, y + 40, 28, DIM)
    const X = x + 22, Y = y + 92, W = w - 44, H = h - 142, end = Math.max(s.recs.at(-1)!.t, 1e-12), stride = Math.max(1, Math.floor(s.recs.length / 300)), recs = s.recs.filter((_, i) => i % stride === 0 || i === s.recs.length - 1)
    let lo = Infinity, hi = -Infinity; for (const q of recs) for (const l of lines) { const v = l.f(q); if (!Number.isFinite(v) || (o.log && v <= 0)) continue; lo = Math.min(lo, v); hi = Math.max(hi, v) }
    if (!(hi > -Infinity)) return; if (!o.log) { lo = Math.min(lo, 0); hi = Math.max(hi, 0) } if (hi === lo) { hi = o.log ? hi * 2 : hi + 1; if (o.log) lo /= 2 }
    const ty = (v: number) => Y + H * (1 - (o.log ? Math.log(v / lo) / Math.log(hi / lo) : (v - lo) / (hi - lo))), tx = (t: number) => X + (W * t) / end
    g.fillStyle = LINE; for (const k of [0, 0.5, 1]) g.fillRect(X, Y + H * k, W, 2); if (!o.log && lo < 0 && hi > 0) { g.fillStyle = '#56646c'; g.fillRect(X, ty(0) - 1, W, 2) }
    this.put(g, o.fmt(hi), X, Y - 8, 24, DIM); this.put(g, o.fmt(lo), X, Y + H + 30, 24, DIM); this.put(g, time(end).join(' '), X + W, Y + H + 30, 24, DIM, 'right')
    let ly = y + 40
    for (const l of lines) {
      g.strokeStyle = l.c; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); let on = false
      for (const q of recs) { const v = l.f(q); if (!Number.isFinite(v) || (o.log && v <= 0)) { on = false; continue } on ? g.lineTo(tx(q.t), ty(v)) : g.moveTo(tx(q.t), ty(v)); on = true } g.stroke()
      const v = l.f(r); if (Number.isFinite(v) && (!o.log || v > 0)) { g.fillStyle = l.c; g.beginPath(); g.arc(tx(r.t), ty(v), 9, 0, 7); g.fill() }
      if (l.name) { g.fillStyle = l.c; g.fillRect(x + w - 128, ly - 13, 18, 6); this.put(g, l.name, x + w - 20, ly, 26, INK, 'right'); ly += 30 }
    }
    g.fillStyle = 'rgba(238,243,245,.55)'; g.fillRect(tx(r.t) - 1, Y, 2, H)
  }
  private wrap(g: G, s: string, x: number, y: number, W: number, px: number, lines: number, c = INK, lh = 1.25) { g.font = `600 ${px}px ${F}`; let l = '', n = 0; const ws = s.split(' '); for (let i = 0; i < ws.length; i++) { const t = l ? l + ' ' + ws[i] : ws[i]; if (g.measureText(t).width > W && l) { if (++n === lines) { this.put(g, l + '…', x, y, px, c); return n } this.put(g, l, x, y, px, c); y += px * lh; l = ws[i] } else l = t } this.put(g, l, x, y, px, c); return n + 1 }
  /** Records to beat, what the shots have taught, and the newest papers. */
  private research(g: G, w: number, h: number, a: Archive, plant: Plant, R: Research) {
    this.put(g, 'Research', 28, 62, 44); this.key(g, 'shots', 'Back to shots', w - 268, 24, 240, 58)
    const cw = 690; this.put(g, 'Records to beat', 28, 124, 32, DIM); let y = 142
    const best = Math.max(0, ...a.shots.filter((s) => !s.p.sealed).filter((s) => s.verdict === 'net' || s.verdict === 'held').map((s) => s.recs.at(-1)!.t))
    const card = (t: string, val: string, who: string, note: string, url: string, beat: string) => { g.fillStyle = PANEL; g.beginPath(); g.roundRect(28, y, cw, 122, 10); g.fill(); this.put(g, t, 46, y + 34, 25, DIM); this.put(g, val, 46, y + 82, 46); g.font = `600 46px ${F}`; const vx = 46 + g.measureText(val).width + 20; this.put(g, who, vx, y + 80, 25, INK, 'left', 600, cw + 10 - vx); this.put(g, note, 46, y + 111, 22, DIM, 'left', 600, cw - 36); if (beat) this.put(g, beat, cw + 8, y + 34, 24, GOOD, 'right'); this.hits.push({ x: 28, y, w: cw, h: 122, id: 'open:' + url }); y += 132 }
    for (const r of R.records) card(r.label, r.seconds > 999 ? r.seconds.toLocaleString('en') + ' s' : time(r.seconds).join(' '), `${r.holder}, ${r.when}`, r.note, r.url, best > r.seconds ? 'Passed in the model' : '')
    card(GAIN.label, GAIN.value, `${GAIN.holder}, ${GAIN.when}`, GAIN.note, GAIN.url, '')
    // learned law
    const l = learn(a.shots); this.put(g, 'What your shots have taught it', 28, y + 34, 32, DIM); y += 52; g.fillStyle = PANEL; g.beginPath(); g.roundRect(28, y, cw, h - y - 28, 10); g.fill()
    if (!l) this.wrap(g, 'Nothing yet. Fire a shot and it starts fitting how fast heat leaks, then predicts the next one.', 46, y + 46, cw - 40, 29, 3)
    else {
      this.put(g, `From ${l.shots} ${l.shots === 1 ? 'shot' : 'shots'}: doubling this changes hold time by`, 46, y + 38, 26, DIM)
      NAMES.forEach((n, i) => { const x = 46 + (i % 2) * 330, yy = y + 78 + Math.floor(i / 2) * 38, f = 2 ** -l.k[i]; this.put(g, n[0].toUpperCase() + n.slice(1), x, yy, 27, DIM); this.put(g, l.tested[i] ? `${f >= 10 ? f.toFixed(0) : f.toPrecision(2)} x` : 'untried', x + 300, yy, 27, l.tested[i] ? INK : DIM, 'right') })
      const g0 = a.shots.filter((s) => s.guess).slice(-12), err = (s: ShotRecord) => Math.abs(s.guess!.tau / s.first.tau - 1) * 100
      const yy = y + 160; if (g0.length) { this.put(g, 'How far off each prediction was', 46, yy, 26, DIM); const bw = (cw - 60) / 12, top = yy + 16, H = h - 28 - top - 44; g0.forEach((s, i) => { const e = err(s), bh = Math.max(4, Math.min(1, e / 100) * H), x = 46 + i * bw; g.fillStyle = e < 25 ? GOOD : AMBER; g.beginPath(); g.roundRect(x, top + 24 + H - bh, bw - 8, bh, [5, 5, 0, 0]); g.fill(); this.put(g, e > 999 ? '>999%' : e.toFixed(0) + '%', x + (bw - 8) / 2, top + 18 + H - bh, 20, INK, 'center', 600, bw - 4) }) } else this.wrap(g, 'Fire a second shot to see how well it predicts.', 46, yy, cw - 40, 26, 2, DIM)
    }
    // papers
    const X = cw + 62, W = w - X - 28, claims = R.claims; this.put(g, 'Newest papers', X, 124, 32, DIM); this.key(g, 'refresh', R.busy ? 'Checking' : 'Check now', w - 208, 94, 180, 44, false, R.busy)
    const d = R.lib.fetched ? new Date(R.lib.fetched) : null; this.put(g, `${R.problem ? R.problem + '. ' : ''}${d ? `List from ${d.getDate()} ${d.toLocaleString('en', { month: 'short' })} ${d.getFullYear()}` : 'No list yet'}. Records checked ${CHECKED}.`, X, 168, 23, R.problem ? AMBER : DIM, 'left', 600, W)
    let py = 186
    const c = claims[0]; if (c) { const wide = W - 36; g.fillStyle = '#33270f'; g.beginPath(); g.roundRect(X, py, W, 232, 10); g.fill(); this.put(g, `Possible new record: ${time(c.seconds).join(' ')}`, X + 18, py + 42, 32, AMBER, 'left', 600, wide); this.wrap(g, c.quote, X + 18, py + 78, wide, 23, 3); this.key(g, 'open:' + c.url, 'Read paper', X + 18, py + 164, 220, 54); this.key(g, 'accept', 'Accept', X + 250, py + 164, 180, 54); this.key(g, 'ignore', 'Ignore', X + 442, py + 164, 180, 54); py += 244 }
    const rows = Math.floor((h - 92 - py) / 98), list = R.lib.papers; this.from = Math.max(0, Math.min(this.from, list.length - rows))
    list.slice(this.from, this.from + rows).forEach((p, i) => { const yy = py + i * 98; g.fillStyle = PANEL; g.beginPath(); g.roundRect(X, yy, W, 90, 10); g.fill(); this.wrap(g, p.title, X + 18, yy + 30, W - 36, 24, 2, INK, 1.12); this.put(g, `${p.date}   ${/arxiv/i.test(p.venue + p.url) ? 'arXiv, not peer reviewed' : p.venue}`, X + 18, yy + 82, 20, DIM, 'left', 600, W - 36); this.hits.push({ x: X, y: yy, w: W, h: 90, id: 'open:' + p.url }) })
    this.key(g, 'pnewer', 'Newer', X, h - 80, 180, 52, false, this.from === 0); this.key(g, 'polder', 'Older', X + 192, h - 80, 180, 52, false, this.from >= list.length - rows); this.put(g, 'Tap a paper to open it', w - 28, h - 46, 24, DIM, 'right')
    void plant
  }
  draw(g: G, w: number, h: number, a: Archive, v: View, plant: Plant, R: Research) {
    this.drawFull(g, w, h, a, v, plant, R)
    if (this.boot && this.page === 'shots') { this.hits = this.hits.filter((q) => q.x < SX - 20); drawStart(g, SX + 6, 14, w - SX - 24, h - 28, plant) }
  }
  private drawFull(g: G, w: number, h: number, a: Archive, v: View, plant: Plant, R: Research) {
    this.k = 1; this.hits = []; g.fillStyle = BG; g.fillRect(0, 0, w, h)
    if (this.page === 'research') { this.research(g, w, h, a, plant, R); return }
    // history
    this.put(g, 'Shots', 28, 62, 44); this.key(g, 'research', R.claims.length ? 'Research !' : 'Research', SX - 208, 24, 184, 52)
    if (a.running) this.key(g, 'live', `Live: shot ${a.live!.id}`, 24, 88, SX - 48, 62, v.live); else this.key(g, 'suggest', 'Suggest next shot', 24, 88, SX - 48, 62)
    let top = 164; if (plant.idea && !a.running) { const q = plant.set, tall = 72 + 30 * Math.min(5, Math.ceil(plant.idea.length / 31)); g.fillStyle = '#1d2a22'; g.beginPath(); g.roundRect(24, 160, SX - 48, tall, 10); g.fill(); this.put(g, `${showKnob('B', q.B)}, ${showKnob('radius', q.radius)}, ${showKnob('T0', q.T0)}`, 42, 202, 32, GOOD, 'left', 600, SX - 84); this.wrap(g, plant.idea, 42, 236, SX - 84, 24, 5); top = 170 + tall }
    const rows = Math.floor((h - 92 - top) / 96), list = [...a.shots].reverse(); this.scroll = Math.max(0, Math.min(this.scroll, list.length - rows))
    if (!list.length && !a.running) { this.put(g, 'Nothing fired yet.', 28, 200, 32, DIM); this.put(g, 'Every shot is saved here.', 28, 242, 32, DIM) }
    list.slice(this.scroll, this.scroll + rows).forEach((s, i) => {
      const y = top + i * 96, on = s === a.picked; g.fillStyle = on ? '#24323a' : PANEL; g.beginPath(); g.roundRect(24, y, SX - 48, 88, 10); g.fill(); this.hits.push({ x: 24, y, w: SX - 48, h: 88, id: 'pick:' + s.id })
      this.put(g, `${s.id}`, 42, y + 56, 40, on ? INK : DIM, 'left', 600, 60); this.put(g, s.name + (s.star ? '  ★' : ''), 112, y + 38, 30, INK, 'left', 600, 300)
      this.put(g, s.wins?.length ? s.wins.at(-1)! : word(s), 112, y + 73, 27, s.wins?.length ? AMBER : tone(s), 'left', 600, 150); const d = new Date(s.date); this.put(g, `${d.getDate()}/${d.getMonth() + 1}  ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, SX - 42, y + 73, 25, DIM, 'right')
    })
    if (list.length > rows) { this.key(g, 'newer', 'Newer', 24, h - 80, 200, 60, false, this.scroll === 0); this.key(g, 'older', 'Older', 236, h - 80, 200, 60, false, this.scroll >= list.length - rows) }
    g.fillStyle = LINE; g.fillRect(SX, 0, 2, h)
    const x0 = SX + 30, W = w - x0 - 28, s = v.shot, r = v.r
    if (!s || !r) { this.put(g, 'Ready for the first experiment', x0, 90, 56); this.put(g, 'Pick a preset on the left tablet, press Start up, then Fire.', x0, 144, 34, DIM); const e = plant.expected; if (e) { this.put(g, `${plant.preset >= 0 ? PRESETS[plant.preset].name : 'Your settings'}: expect ${verdictText(e)[0].toLowerCase()}`, x0, 230, 40, AMBER); this.put(g, verdictText(e)[1], x0, 280, 32, DIM) } return }
    // headline
    const party = plant.win && v.live
    const n = r.now, p = s.p, over = !v.live || !a.running, [vt, vs] = over ? verdictText({ verdict: s.verdict, first: s.first, now: s.recs.at(-1)!.now } as Parameters<typeof verdictText>[0]) : [r.ending === 'steady' ? 'Holding steady' : 'Burning', slowed(r.slow)]
    this.put(g, `Shot ${s.id}  ${s.name}`, x0, 62, 46, INK, 'left', 600, 640); this.put(g, vt, x0, 112, 36, over ? tone(s) : HOT); g.font = `600 36px ${F}`; const vw = g.measureText(vt).width; this.put(g, vs, x0 + vw + 22, 111, 29, DIM, 'left', 600, W - vw - 330)
    let bx = w - 28; const tag = (t: string, bg: string, c: string) => { g.font = `700 25px ${F}`; const tw = g.measureText(t).width + 28; bx -= tw; g.fillStyle = bg; g.beginPath(); g.roundRect(bx, 28, tw, 44, 8); g.fill(); this.put(g, t, bx + tw / 2, 59, 25, c, 'center', 700); bx -= 12 }
    tag(p.best ? 'Most realistic so far' : 'Level 0: toy model', '#24323a', INK); if (p.sealed) tag('Impossible: no heat leak', AMBER, '#1d1200'); else if (p.turbulence < 0.1 && !p.best) tag('Hypothetical', AMBER, '#1d1200'); if (!v.live) tag('Replay', '#e9f0f2', '#0a0e10')
    const G0 = s.guess, told = G0 ? `   predicted hold ${time(G0.tau).join(' ')}, got ${time(s.first.tau).join(' ')}` : ''
    if (party) { g.fillStyle = AMBER; g.beginPath(); g.roundRect(x0, 14, W, 150, 12); g.fill(); this.put(g, plant.win!.title, x0 + 24, 88, 68, '#1d1200', 'left', 700); this.put(g, plant.win!.sub, x0 + 24, 138, 32, '#1d1200', 'left', 600, W - 48) }
    else this.put(g, `${p.fuel}   ${showKnob('B', p.B)}   radius ${showKnob('radius', p.radius)}   length ${showKnob('length', p.length)}   ${p.best ? `leaks from tested sims${p.best.push ? ', pushed' : ''}` : `turbulence ${p.turbulence.toFixed(2)}`}   Zeff ${p.zeff.toFixed(2)}${told}`, x0, 154, 27, DIM, 'left', 600, W)
    // numbers
    const is = netIs(s, r), bq = heldQ(s), pw = (x: number) => power(x).join(' '), cells: [string, string, string?][] = [
      ['Temperature', kev(n.T), HOT], ['In degrees', degrees(n.T).replace('million °C', 'M °C')], ['Density', `${sci(s.n)} /m³`], ['Beta', n.beta.toPrecision(2)], ['Stored heat', `${pw(n.W).replace(/W$/, 'J')}`],
      ['Heat hold time', time(n.tau).join(' '), ICE], ['Hold time needed', time(n.tauNeeded).join(' ') || '∞', AMBER], ['Heat leakage', n.chi ? `${n.chi.toPrecision(2)} m²/s` : 'off'], ['Wall load', `${(n.wallLoad / 1e6).toPrecision(2)} MW/m²`, n.wallLoad > 1e7 ? BAD : INK], ['Neutrons', `${n.neutrons < 1 ? 0 : sci(n.neutrons)} /s`],
      ['Fusion power', pw(n.fusion)], ['Heating power', pw(n.heat)], ['Q', Number.isFinite(n.Q) ? n.Q.toPrecision(2) : '∞'], ['Best Q while held', bq === null ? 'never held' : Number.isFinite(bq) ? bq.toPrecision(2) : '∞'], [is === 'coasting' ? 'Coasting, not a gain' : 'Net electricity', pw(n.net), is === 'coasting' ? AMBER : n.net >= 1 ? GOOD : n.net <= -1 ? BAD : INK]]
    const cw = W / 5; cells.forEach(([l, t, c], i) => { const x = x0 + (i % 5) * cw, y = 178 + Math.floor(i / 5) * 106; g.fillStyle = PANEL; g.beginPath(); g.roundRect(x, y, cw - 12, 96, 10); g.fill(); this.put(g, l, x + 16, y + 35, 25, DIM, 'left', 600, cw - 40); this.put(g, t, x + 16, y + 79, 37, c ?? INK, 'left', 600, cw - 40) })
    // graphs
    const gy = 506, gh = 330, gw = (W - 24) / 3
    this.chart(g, x0, gy, gw, gh, 'Temperature, keV', s, r, [{ f: (q) => q.now.T, c: HOT }], { fmt: (x) => x.toPrecision(3) })
    this.chart(g, x0 + gw + 12, gy, gw, gh, 'Hold time (log)', s, r, [{ f: (q) => q.now.tau, c: ICE, name: 'got' }, { f: (q) => q.now.tauNeeded, c: AMBER, name: 'need' }], { log: true, fmt: (x) => time(x).join(' ') })
    this.chart(g, x0 + 2 * (gw + 12), gy, gw, gh, 'Net electricity', s, r, [{ f: (q) => q.now.net, c: '#c9d6db' }], { fmt: pw })
    // replay
    const by = 916, d = duration(s)
    if (v.live) {
      if (!a.running) return
      const calm = r.ending === 'steady'; this.key(g, 'livepause', plant.paused ? '>' : '||', x0, by, 100, 66, plant.paused); this.key(g, 'liveslow', 'Slower', x0 + 112, by, 130, 66, false, plant.boost === 1); this.key(g, 'livefast', '>>', x0 + 254, by, 100, 66, plant.boost > 1, !calm)
      this.put(g, `${plant.paused ? 'Paused' : 'Recording'}, T+ ${time(r.t).join(' ')}`, x0 + 376, by + 32, 34, HOT); const next = plant.records().filter((q) => q.seconds > r.t).sort((p, q) => p.seconds - q.seconds)[0]
      this.put(g, calm ? (next ? `Next record: ${time(next.seconds).join(' ')}, ${next.holder}` : 'Past every record on file') : 'Fast forward unlocks once the plasma holds steady', x0 + 376, by + 64, 25, DIM, 'left', 600, W - 380); return
    }
    BAR.x = x0; BAR.w = W; BAR.y = 868; g.fillStyle = '#233037'; g.beginPath(); g.roundRect(x0, BAR.y, W, 14, 7); g.fill(); const f = d ? a.pos / d : 0; g.fillStyle = HOT; g.beginPath(); g.roundRect(x0, BAR.y, Math.max(14, W * f), 14, 7); g.fill()
    for (const e of s.events) { g.fillStyle = AMBER; g.fillRect(x0 + (W * e.w) / (d || 1) - 3, BAR.y - 8, 6, 30) } g.fillStyle = INK; g.beginPath(); g.arc(x0 + W * f, BAR.y + 7, 17, 0, 7); g.fill(); this.hits.push({ x: x0 - 20, y: BAR.y - 24, w: W + 40, h: 62, id: 'scrub' })
    let kx = x0; const k = (id: string, t: string, kw: number, on = false) => { this.key(g, id, t, kx, by, kw, 66, on); kx += kw + 8 }
    k('prevframe', '|<', 72); k('rewind', '<<', 80, a.playing && a.speed < 0); k('play', a.playing ? '||' : '>', 100, a.playing); k('forward', '>>', 80, a.playing && a.speed > 1); k('nextframe', '>|', 72); k('slower', 'Slower', 116)
    this.put(g, `${a.speed}x`, kx + 12, by + 30, 30, INK); this.put(g, `T+ ${time(r.t).join(' ')}`, kx + 12, by + 60, 24, DIM, 'left', 600, x0 + W - 404 - kx)
    kx = x0 + W - 388; k('clone', 'Reuse', 116); k('star', s.star ? 'Unstar' : 'Star', 116, s.star); k('delete', this.sure ? 'Sure?' : 'Delete', 126, !!this.sure)
  }
  /** Phone layout: the same figures, one page at a time, at twice the size. */
  drawBig(g: G, w: number, h: number, a: Archive, v: View, plant: Plant, R: Research) {
    this.k = 2; this.hits = []; g.save(); g.scale(2, 2); w /= 2; h /= 2; g.fillStyle = BG; g.fillRect(0, 0, w, h)
    PAGES.forEach(([id, n], i) => this.key(g, 'big:' + id, id === 'papers' && R.claims.length ? n + ' !' : n, 6 + i * 132, 6, 126, 50, this.big === id))
    const card = (x: number, y: number, W: number, H: number) => { g.fillStyle = PANEL; g.beginPath(); g.roundRect(x, y, W, H, 9); g.fill() }, s = v.shot, r = v.r
    const none = (t: string) => this.wrap(g, t, 24, 130, w - 48, 34, 5, DIM)
    if (this.boot) { drawStart(g, 4, 62, w - 8, h - 66, plant); g.restore(); return }
    if (this.big === 'now') {
      if (!s || !r) none('No shots yet. Pick a preset under Set up, press Start up, then Fire.')
      else {
        const n = r.now, is = netIs(s, r), bq = heldQ(s), pw = (x: number) => power(x).join(' '), over = !v.live || !a.running
        this.put(g, `Shot ${s.id}  ${s.name}`, 12, 88, 28, INK, 'left', 600, 330); this.put(g, `${v.live ? '' : 'Replay, '}${over ? word(s).toLowerCase() : r.ending === 'steady' ? 'holding steady' : 'burning'}`, 352, 88, 26, over ? tone(s) : HOT, 'left', 600, 240); this.put(g, s.p.turbulence < 0.1 ? 'Hypothetical' : 'Toy model', w - 12, 88, 24, s.p.turbulence < 0.1 ? AMBER : DIM, 'right')
        const C: [string, string, string?][] = [['Temperature', `${n.T.toPrecision(3)} keV`, HOT], ['Fusion power', pw(n.fusion)], ['Heating', pw(n.heat)], [is === 'coasting' ? 'Coasting' : 'Net power', pw(n.net), is === 'coasting' ? AMBER : n.net >= 1 ? GOOD : n.net <= -1 ? BAD : INK], ['Hold time', time(n.tau).join(' '), ICE], ['Needed', time(n.tauNeeded).join(' '), AMBER], ['Q', Number.isFinite(n.Q) ? n.Q.toPrecision(2) : '∞'], ['Best Q held', bq === null ? 'never' : Number.isFinite(bq) ? bq.toPrecision(2) : '∞'], ['Density', `${sci(s.n)} /m³`], ['Beta', n.beta.toPrecision(2)], ['Leakage', `${n.chi.toPrecision(2)} m²/s`], ['Wall', `${(n.wallLoad / 1e6).toPrecision(2)} MW/m²`, n.wallLoad > 1e7 ? BAD : INK]]
        C.forEach(([l, t, c], i) => { const x = 8 + (i % 4) * 197, y = 102 + Math.floor(i / 4) * 102; card(x, y, 191, 94); this.put(g, l, x + 12, y + 33, 25, DIM, 'left', 600, 168); this.put(g, t, x + 12, y + 76, 34, c ?? INK, 'left', 600, 168) })
      }
    } else if (this.big === 'graphs') {
      if (!s || !r) none('Graphs appear when you fire a shot.')
      else {
        const pw = (x: number) => power(x).join(' '); this.graph %= 3
        if (this.graph === 0) this.chart(g, 8, 64, w - 16, 344, `Shot ${s.id}: temperature, keV`, s, r, [{ f: (q) => q.now.T, c: HOT }], { fmt: (x) => x.toPrecision(3) })
        if (this.graph === 1) this.chart(g, 8, 64, w - 16, 344, `Shot ${s.id}: hold time (log scale)`, s, r, [{ f: (q) => q.now.tau, c: ICE, name: 'got' }, { f: (q) => q.now.tauNeeded, c: AMBER, name: 'need' }], { log: true, fmt: (x) => time(x).join(' ') })
        if (this.graph === 2) this.chart(g, 8, 64, w - 16, 344, `Shot ${s.id}: net electricity`, s, r, [{ f: (q) => q.now.net, c: '#c9d6db' }], { fmt: pw })
        this.put(g, 'Tap for next graph', w / 2 + 40, 393, 24, DIM, 'center'); this.hits.push({ x: 8, y: 64, w: w - 16, h: 344, id: 'graph' })
      }
    } else if (this.big === 'list') {
      const list = [...a.shots].reverse(), rows = 4, idea = plant.idea && !a.running; this.scroll = Math.max(0, Math.min(this.scroll, list.length - rows))
      if (idea) { card(8, 64, w - 16, 96); this.put(g, `Next: ${showKnob('B', plant.set.B)}, ${showKnob('radius', plant.set.radius)}, ${showKnob('T0', plant.set.T0)}`, 22, 94, 27, GOOD, 'left', 600, w - 44); this.wrap(g, plant.idea, 22, 122, w - 44, 23, 2) } else if (!list.length) none('Every shot is saved here.')
      const n = idea ? 3 : rows, top = idea ? 168 : 64
      list.slice(this.scroll, this.scroll + n).forEach((q, i) => { const y = top + i * 84, on = q === a.picked; g.fillStyle = on ? '#2b3b44' : PANEL; g.beginPath(); g.roundRect(8, y, w - 16, 78, 9); g.fill(); this.hits.push({ x: 8, y, w: w - 16, h: 78, id: 'pick:' + q.id }); this.put(g, String(q.id), 24, y + 50, 36, DIM, 'left', 600, 60); this.put(g, q.name + (q.star ? '  ★' : ''), 96, y + 35, 28, INK, 'left', 600, 340); this.put(g, q.wins?.length ? q.wins.at(-1)! : word(q), 96, y + 67, 26, q.wins?.length ? AMBER : tone(q)); const d = new Date(q.date); this.put(g, `${d.getDate()}/${d.getMonth() + 1}  ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, w - 24, y + 35, 25, DIM, 'right'); this.put(g, `peak ${q.peakT.toPrecision(3)} keV, best Q ${q.bestQ.toPrecision(2)}`, w - 24, y + 67, 24, DIM, 'right', 600, 380) })
      this.key(g, 'suggest', 'Suggest next', 8, 424, 230, 68, false, a.running); this.key(g, 'newer', 'Newer', w - 288, 424, 136, 68, false, this.scroll === 0); this.key(g, 'older', 'Older', w - 144, 424, 136, 68, false, this.scroll >= list.length - rows); if (a.running) this.key(g, 'live', 'Go live', 250, 424, 200, 68, v.live)
    } else if (this.big === 'records') {
      const best = Math.max(0, ...a.shots.filter((q) => !q.p.sealed).filter((q) => q.verdict === 'net' || q.verdict === 'held').map((q) => q.recs.at(-1)!.t))
      ;[...R.records.map((q) => [q.label, q.seconds > 999 ? q.seconds.toLocaleString('en') + ' s' : time(q.seconds).join(' '), q.holder, q.note, q.url, best > q.seconds ? 'Passed in the model' : q.when]), [GAIN.label, GAIN.value, GAIN.holder, GAIN.note, GAIN.url, GAIN.when]].forEach(([l, t, who, note, url, right], i) => { const y = 64 + i * 143; card(8, y, w - 16, 135); this.put(g, l, 22, y + 32, 25, DIM); this.put(g, right, w - 22, y + 32, 24, right.startsWith('Passed') ? GOOD : DIM, 'right'); this.put(g, t, 22, y + 80, 44); g.font = `600 44px ${F}`; const x = 40 + g.measureText(t).width; this.put(g, who, x, y + 78, 27, INK, 'left', 600, w - 24 - x); this.put(g, note, 22, y + 117, 24, DIM, 'left', 600, w - 44); this.hits.push({ x: 8, y, w: w - 16, h: 135, id: 'open:' + url }) })
    } else if (this.big === 'learned') {
      const l = learn(a.shots), g0 = a.shots.filter((q) => q.guess).slice(-10)
      if (!l) none('Nothing yet. After each shot it works out how fast heat leaks, then predicts the next one.')
      else {
        this.put(g, `From ${l.shots} ${l.shots === 1 ? 'shot' : 'shots'}: doubling this changes hold time by`, 14, 92, 27, DIM, 'left', 600, w - 28)
        NAMES.forEach((n, i) => { const x = 8 + (i % 2) * 394, y = 106 + Math.floor(i / 2) * 62, f = 2 ** -l.k[i]; card(x, y, 386, 56); this.put(g, n[0].toUpperCase() + n.slice(1), x + 16, y + 38, 28, DIM); this.put(g, l.tested[i] ? `${f >= 10 ? f.toFixed(0) : f.toPrecision(2)} x` : 'untried', x + 370, y + 38, 30, l.tested[i] ? INK : DIM, 'right') })
        this.put(g, g0.length ? 'How far off each prediction was' : 'Fire a second shot to see how well it predicts', 14, 266, 27, DIM); const bw = (w - 16) / 10, H = 150
        g0.forEach((q, i) => { const e = Math.abs(q.guess!.tau / q.first.tau - 1) * 100, bh = Math.max(5, Math.min(1, e / 100) * H), x = 8 + i * bw; g.fillStyle = e < 25 ? GOOD : AMBER; g.beginPath(); g.roundRect(x, 484 - bh, bw - 8, bh, [6, 6, 0, 0]); g.fill(); this.put(g, e > 999 ? '>999%' : e.toFixed(0) + '%', x + (bw - 8) / 2, 474 - bh, 25, INK, 'center', 600, bw - 4) })
      }
    } else {
      let y = 104; const c = R.claims[0], d = R.lib.fetched ? new Date(R.lib.fetched) : null
      this.put(g, `${R.problem ? 'No live updates here. ' : ''}${d ? `List from ${d.getDate()} ${d.toLocaleString('en', { month: 'short' })} ${d.getFullYear()}` : 'No list yet'}`, 14, 90, 24, R.problem ? AMBER : DIM, 'left', 600, w - 28)
      if (c) { g.fillStyle = '#33270f'; g.beginPath(); g.roundRect(8, y, w - 16, 170, 9); g.fill(); this.put(g, `Possible new record: ${time(c.seconds).join(' ')}`, 22, y + 36, 29, AMBER); this.wrap(g, c.quote, 22, y + 68, w - 44, 23, 2); this.key(g, 'open:' + c.url, 'Read paper', 22, y + 108, 200, 54); this.key(g, 'accept', 'Accept', 232, y + 108, 170, 54); this.key(g, 'ignore', 'Ignore', 412, y + 108, 170, 54); y += 178 }
      const rows = Math.floor((418 - y) / 103), list = R.lib.papers; this.from = Math.max(0, Math.min(this.from, list.length - rows))
      list.slice(this.from, this.from + rows).forEach((p, i) => { const yy = y + i * 103; card(8, yy, w - 16, 96); this.wrap(g, p.title, 22, yy + 30, w - 44, 25, 2, INK, 1.15); this.put(g, `${p.date}   ${/arxiv/i.test(p.venue + p.url) ? 'arXiv, not peer reviewed' : p.venue}`, 22, yy + 86, 22, DIM, 'left', 600, w - 44); this.hits.push({ x: 8, y: yy, w: w - 16, h: 96, id: 'open:' + p.url }) })
      this.key(g, 'pnewer', 'Newer', 8, 424, 180, 68, false, this.from === 0); this.key(g, 'polder', 'Older', 196, 424, 180, 68, false, this.from >= list.length - rows); this.key(g, 'refresh', R.busy ? 'Checking' : 'Check now', w - 228, 424, 220, 68, false, R.busy)
    }
    if ((this.big === 'now' || this.big === 'graphs') && s && r) {
      if (v.live) { if (a.running) { const calm = r.ending === 'steady'; this.key(g, 'livepause', plant.paused ? '>' : '||', 8, 424, 110, 68, plant.paused); this.key(g, 'livefast', '>>', 126, 424, 110, 68, plant.boost > 1, !calm); this.key(g, 'liveslow', 'Slower', 244, 424, 130, 68, false, plant.boost === 1); this.put(g, `T+ ${time(r.t).join(' ')}${plant.boost > 1 ? `, ${plant.boost.toLocaleString('en')}x` : ''}`, 390, 456, 30, HOT, 'left', 600, 400); this.put(g, calm ? 'Steady: fast forward is on' : 'Fast forward needs a steady plasma', 390, 487, 23, DIM, 'left', 600, 400) } }
      else {
        const d = duration(s), f = d ? a.pos / d : 0; BAR.x = 24; BAR.w = w - 48; BAR.y = 416; g.fillStyle = '#233037'; g.fillRect(24, 416, BAR.w, 8); g.fillStyle = HOT; g.fillRect(24, 416, BAR.w * f, 8); g.fillStyle = INK; g.beginPath(); g.arc(24 + BAR.w * f, 420, 12, 0, 7); g.fill(); this.hits.push({ x: 0, y: 404, w, h: 32, id: 'scrub' })
        let x = 8; const k = (id: string, t: string, kw: number, on = false) => { this.key(g, id, t, x, 438, kw, 56, on); x += kw + 6 }
        k('prevframe', '|<', 62); k('rewind', '<<', 66, a.playing && a.speed < 0); k('play', a.playing ? '||' : '>', 84, a.playing); k('forward', '>>', 66, a.playing && a.speed > 1); k('nextframe', '>|', 62); this.put(g, `${a.speed}x`, x + 4, 462, 24); this.put(g, time(r.t).join(' '), x + 4, 489, 22, DIM, 'left', 600, 92); x += 102; k('clone', 'Reuse', 104); k('star', s.star ? 'Unstar' : 'Star', 92, s.star); k('delete', this.sure ? 'Sure?' : 'Delete', 98, !!this.sure)
      }
    }
    if (plant.win && v.live) { g.fillStyle = AMBER; g.beginPath(); g.roundRect(6, 4, w - 12, 90, 10); g.fill(); this.put(g, plant.win.title, 22, 48, 42, '#1d1200', 'left', 700); this.put(g, plant.win.sub, 22, 80, 24, '#1d1200', 'left', 600, w - 44) }
    g.restore()
  }
  /** u, v from the top left. */
  at(u: number, v: number, w: number, h: number) { const x = (u * w) / this.k, y = (v * h) / this.k; return this.hits.find((k) => x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h)?.id }
  scrub(u: number, w: number, a: Archive) { a.seek(((u * w) / this.k - BAR.x) / BAR.w) }
  press(id: string, a: Archive, plant: Plant, R: Research) {
    if (id !== 'delete') this.sure = 0
    if (id.startsWith('big:')) this.big = id.slice(4) as typeof this.big
    if (id === 'graph') this.graph++
    if (id.startsWith('pick:') || id.startsWith('big:') || id === 'research') this.boot = false
    if (id.startsWith('pick:')) { this.big = this.big === 'list' ? 'now' : this.big; const s = a.shots.find((q) => q.id === +id.slice(5)); if (s) a.pick(s) }
    switch (id) {
      case 'live': a.goLive(); break
      case 'research': this.page = 'research'; break
      case 'shots': this.page = 'shots'; break
      case 'suggest': plant.suggest(); break
      case 'refresh': void R.refresh(); break
      case 'accept': if (R.claims[0]) R.accept(R.claims[0]); break
      case 'ignore': if (R.claims[0]) R.ignore(R.claims[0]); break
      case 'polder': this.from += 5; break
      case 'pnewer': this.from -= 5; break
      case 'livepause': plant.pause(); break
      case 'livefast': plant.faster(1); break
      case 'liveslow': plant.faster(-1); break
      case 'older': this.scroll += 4; break
      case 'newer': this.scroll -= 4; break
      case 'play': if (a.running && !a.picked) plant.pause(); else a.toggle(); break
      case 'forward': if (a.running && !a.picked) plant.faster(1); else a.faster(1); break
      case 'slower': a.faster(-1); break
      case 'rewind': a.rewind(); break
      case 'prevframe': a.frame(-1); break
      case 'nextframe': a.frame(1); break
      case 'star': a.star(); break
      case 'delete': if (this.sure) { a.remove(); this.sure = 0 } else this.sure = 1; break
      case 'clone': if (a.picked) plant.clone(a.picked.p, a.picked.name); break
    }
  }
}
