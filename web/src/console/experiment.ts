// The experiment monitor: every number, the graphs, the shot history and the replay controls.
import { PRESETS, heatCapacity } from '../physics/power'
import { power, showKnob, slowed, time, verdictText, type Plant } from './plant'
import { duration, type Archive, type Rec, type ShotRecord, type View } from './recorder'
type G = CanvasRenderingContext2D
const F = '"Barlow","DIN Alternate","Roboto","Segoe UI",system-ui,sans-serif'
const INK = '#eef3f5', DIM = '#93a1a8', LINE = '#263036', BG = '#090d0f', PANEL = '#12191d', HOT = '#ff5c9d', ICE = '#8fd0ff', AMBER = '#ffb648', GOOD = '#7fe3a8', BAD = '#ff7a6a'
const SX = 460, BAR = { x: SX + 30, y: 868, w: 1080, h: 26 }
type Hit = { x: number; y: number; w: number; h: number; id: string }
const word = (s: ShotRecord) => ({ fizzle: 'Heat leak', radiative: 'Radiative', beta: 'Beta limit', scram: 'SCRAM', net: 'Net power', held: 'Held', running: 'Burning', steady: 'Steady' })[s.verdict]
const tone = (s: ShotRecord) => (s.verdict === 'net' ? GOOD : s.verdict === 'held' || s.verdict === 'scram' || s.verdict === 'running' ? INK : AMBER)

export class ExperimentMonitor {
  private hits: Hit[] = []; scroll = 0; private sure = 0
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
  draw(g: G, w: number, h: number, a: Archive, v: View, plant: Plant) {
    this.hits = []; g.fillStyle = BG; g.fillRect(0, 0, w, h)
    // history
    this.put(g, 'Experiments', 28, 62, 44); this.put(g, a.shots.length ? `${a.shots.length} on file` : '', SX - 28, 60, 27, DIM, 'right')
    if (a.running) this.key(g, 'live', `Live: shot ${a.live!.id}`, 24, 88, SX - 48, 62, v.live)
    const top = a.running ? 164 : 92, rows = Math.floor((h - 92 - top) / 96), list = [...a.shots].reverse(); this.scroll = Math.max(0, Math.min(this.scroll, list.length - rows))
    if (!list.length && !a.running) { this.put(g, 'Nothing fired yet.', 28, 150, 32, DIM); this.put(g, 'Every shot is saved here.', 28, 192, 32, DIM) }
    list.slice(this.scroll, this.scroll + rows).forEach((s, i) => {
      const y = top + i * 96, on = s === a.picked; g.fillStyle = on ? '#24323a' : PANEL; g.beginPath(); g.roundRect(24, y, SX - 48, 88, 10); g.fill(); this.hits.push({ x: 24, y, w: SX - 48, h: 88, id: 'pick:' + s.id })
      this.put(g, `${s.id}`, 42, y + 56, 40, on ? INK : DIM, 'left', 600, 60); this.put(g, s.name + (s.star ? '  ★' : ''), 112, y + 38, 30, INK, 'left', 600, 300)
      this.put(g, word(s), 112, y + 73, 27, tone(s)); const d = new Date(s.date); this.put(g, `${d.getDate()}/${d.getMonth() + 1}  ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, SX - 42, y + 73, 25, DIM, 'right')
    })
    if (list.length > rows) { this.key(g, 'newer', 'Newer', 24, h - 80, 200, 60, false, this.scroll === 0); this.key(g, 'older', 'Older', 236, h - 80, 200, 60, false, this.scroll >= list.length - rows) }
    g.fillStyle = LINE; g.fillRect(SX, 0, 2, h)
    const x0 = SX + 30, W = w - x0 - 28, s = v.shot, r = v.r
    if (!s || !r) { this.put(g, 'Ready for the first experiment', x0, 90, 56); this.put(g, 'Pick a preset on the left tablet, press Quick start, then Fire.', x0, 144, 34, DIM); const e = plant.expected; if (e) { this.put(g, `${plant.preset >= 0 ? PRESETS[plant.preset].name : 'Your settings'}: expect ${verdictText(e)[0].toLowerCase()}`, x0, 230, 40, AMBER); this.put(g, verdictText(e)[1], x0, 280, 32, DIM) } return }
    // headline
    const n = r.now, p = s.p, over = !v.live || !a.running, [vt, vs] = over ? verdictText({ verdict: s.verdict, first: s.first, now: s.recs.at(-1)!.now } as Parameters<typeof verdictText>[0]) : [r.ending === 'steady' ? 'Holding steady' : 'Burning', slowed(r.slow)]
    this.put(g, `Shot ${s.id}  ${s.name}`, x0, 62, 46, INK, 'left', 600, 640); this.put(g, vt, x0, 112, 36, over ? tone(s) : HOT); g.font = `600 36px ${F}`; const vw = g.measureText(vt).width; this.put(g, vs, x0 + vw + 22, 111, 29, DIM, 'left', 600, W - vw - 330)
    let bx = w - 28; const tag = (t: string, bg: string, c: string) => { g.font = `700 25px ${F}`; const tw = g.measureText(t).width + 28; bx -= tw; g.fillStyle = bg; g.beginPath(); g.roundRect(bx, 28, tw, 44, 8); g.fill(); this.put(g, t, bx + tw / 2, 59, 25, c, 'center', 700); bx -= 12 }
    tag('Level 0: toy model', '#24323a', INK); if (p.turbulence < 0.1) tag('Hypothetical', AMBER, '#1d1200'); if (!v.live) tag('Replay', '#e9f0f2', '#0a0e10')
    this.put(g, `${p.fuel}   ${showKnob('B', p.B)}   radius ${showKnob('radius', p.radius)}   length ${showKnob('length', p.length)}   turbulence ${p.turbulence.toFixed(2)}   Zeff ${p.zeff.toFixed(2)}`, x0, 154, 27, DIM, 'left', 600, W)
    // numbers
    const pw = (x: number) => power(x).join(' '), cells: [string, string, string?][] = [
      ['Temperature', `${n.T.toPrecision(3)} keV`, HOT], ['In degrees', `${(n.T * 11.604).toPrecision(3)} M °C`], ['Density', `${s.n.toExponential(1).replace('e+', '×10^')} /m³`], ['Beta', n.beta.toPrecision(2)], ['Stored heat', `${pw(n.W).replace(/W$/, 'J')}`],
      ['Heat hold time', time(n.tau).join(' '), ICE], ['Hold time needed', time(n.tauNeeded).join(' ') || '∞', AMBER], ['Heat leakage', `${n.chi.toPrecision(2)} m²/s`], ['Wall load', `${(n.wallLoad / 1e6).toPrecision(2)} MW/m²`, n.wallLoad > 1e7 ? BAD : INK], ['Neutrons', `${n.neutrons < 1 ? 0 : n.neutrons.toExponential(1).replace('e+', '×10^')} /s`],
      ['Fusion power', pw(n.fusion)], ['Heating power', pw(n.heat)], ['Q', Number.isFinite(n.Q) ? n.Q.toPrecision(2) : '∞'], ['Best Q this shot', s.bestQ.toPrecision(2)], ['Net electricity', pw(n.net), n.net > 0 ? GOOD : BAD]]
    const cw = W / 5; cells.forEach(([l, t, c], i) => { const x = x0 + (i % 5) * cw, y = 178 + Math.floor(i / 5) * 106; g.fillStyle = PANEL; g.beginPath(); g.roundRect(x, y, cw - 12, 96, 10); g.fill(); this.put(g, l, x + 16, y + 35, 25, DIM, 'left', 600, cw - 40); this.put(g, t, x + 16, y + 79, 37, c ?? INK, 'left', 600, cw - 40) })
    void heatCapacity
    // graphs
    const gy = 506, gh = 330, gw = (W - 24) / 3
    this.chart(g, x0, gy, gw, gh, 'Temperature, keV', s, r, [{ f: (q) => q.now.T, c: HOT }], { fmt: (x) => x.toPrecision(3) })
    this.chart(g, x0 + gw + 12, gy, gw, gh, 'Hold time, log', s, r, [{ f: (q) => q.now.tau, c: ICE, name: 'got' }, { f: (q) => q.now.tauNeeded, c: AMBER, name: 'needed' }], { log: true, fmt: (x) => time(x).join(' ') })
    this.chart(g, x0 + 2 * (gw + 12), gy, gw, gh, 'Net electricity', s, r, [{ f: (q) => q.now.net, c: '#c9d6db' }], { fmt: pw })
    // replay
    const by = 916, d = duration(s)
    if (v.live) { this.put(g, a.running ? `Recording, T+ ${time(r.t).join(' ')}` : '', x0, by + 44, 36, HOT); this.put(g, 'Replay controls appear when the shot ends', x0, 884, 28, DIM); return }
    BAR.x = x0; BAR.w = W; g.fillStyle = '#233037'; g.beginPath(); g.roundRect(x0, BAR.y, W, 14, 7); g.fill(); const f = d ? a.pos / d : 0; g.fillStyle = HOT; g.beginPath(); g.roundRect(x0, BAR.y, Math.max(14, W * f), 14, 7); g.fill()
    for (const e of s.events) { g.fillStyle = AMBER; g.fillRect(x0 + (W * e.w) / (d || 1) - 3, BAR.y - 8, 6, 30) } g.fillStyle = INK; g.beginPath(); g.arc(x0 + W * f, BAR.y + 7, 17, 0, 7); g.fill(); this.hits.push({ x: x0 - 20, y: BAR.y - 24, w: W + 40, h: 62, id: 'scrub' })
    let kx = x0; const k = (id: string, t: string, kw: number, on = false) => { this.key(g, id, t, kx, by, kw, 66, on); kx += kw + 8 }
    k('prevframe', '|<', 72); k('rewind', '<<', 80, a.playing && a.speed < 0); k('play', a.playing ? '||' : '>', 100, a.playing); k('forward', '>>', 80, a.playing && a.speed > 1); k('nextframe', '>|', 72); k('slower', 'Slower', 116)
    const near = s.events.filter((e) => e.w <= a.pos + 1e-6).at(-1)
    this.put(g, `${a.speed}x`, kx + 12, by + 30, 30, INK); this.put(g, `T+ ${time(r.t).join(' ')}${near ? ', ' + near.label : ''}`, kx + 12, by + 60, 24, DIM, 'left', 600, x0 + W - 478 - kx)
    kx = x0 + W - 462; k('clone', 'Use settings', 190); k('star', s.star ? 'Unstar' : 'Star', 116, s.star); k('delete', this.sure ? 'Sure?' : 'Delete', 132, !!this.sure)
  }
  /** u, v from the top left. */
  at(u: number, v: number, w: number, h: number) { const x = u * w, y = v * h; return this.hits.find((k) => x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h)?.id }
  scrub(u: number, w: number, a: Archive) { a.seek((u * w - BAR.x) / BAR.w) }
  press(id: string, a: Archive, plant: Plant) {
    if (id !== 'delete') this.sure = 0
    if (id.startsWith('pick:')) { const s = a.shots.find((q) => q.id === +id.slice(5)); if (s) a.pick(s) }
    switch (id) {
      case 'live': a.goLive(); break
      case 'older': this.scroll += 4; break
      case 'newer': this.scroll -= 4; break
      case 'play': a.toggle(); break
      case 'forward': a.faster(1); break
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
