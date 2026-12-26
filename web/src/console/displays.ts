// Digital displays on the desk. Every number comes from the power-balance model, the ion simulation or the robot.
import { degrees, kev } from '../physics/hot'
import { PRESETS } from '../physics/power'
import { PLASMA } from '../view/reactor'
import type { IonLayer } from '../view/ionLayer'
import { LIMITS, power, showKnob, time, toDial, fromDial, verdictText, type Knob, type Plant } from './plant'
import { COLD_K, quenchTemp } from '../physics/hazards'
import { pascals } from './startup'
import type { Robot } from './robot'
import { netIs, type View } from './recorder'
type G = CanvasRenderingContext2D
const sci = (v: number) => v < 1 ? '0' : v.toExponential(1).replace(/e\+(\d+)/, (_, e: string) => ' × 10' + [...e].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c]).join(''))
const F = '"Barlow","DIN Alternate","Roboto","Segoe UI",system-ui,sans-serif'
const INK = '#eef3f5', DIM = '#93a1a8', LINE = '#2b3439', BG = '#0a0e10', HOT = '#ff5c9d', ICE = '#8fd0ff', AMBER = '#ffb648', GOOD = '#7fe3a8', BAD = '#ff6a5a'
const put = (g: G, s: string, x: number, y: number, px: number, c = INK, a: CanvasTextAlign = 'left', w = 600, max?: number) => { g.font = `${w} ${px}px ${F}`; g.textAlign = a; g.textBaseline = 'alphabetic'; g.fillStyle = c; g.fillText(s, x, y, max) }
const key = (g: G, s: string, x: number, y: number, w: number, h: number, on = false, off = false) => { g.fillStyle = on ? '#d5dde0' : '#1c262c'; g.beginPath(); g.roundRect(x, y, w, h, 12); g.fill(); put(g, s, x + w / 2, y + h / 2 + 13, 38, on ? '#0b0f11' : off ? '#55626a' : INK, 'center', 600, w - 14) }
const tabs = (g: G, names: string[], tab: number, w: number) => names.forEach((t, i) => key(g, t, 24 + (i * (w - 48)) / names.length, 20, (w - 48) / names.length - 10, 80, i === tab))
const tabAt = (n: number, u: number, v: number) => (v < 0.16 ? Math.min(n - 1, Math.max(0, Math.floor(u * n))) : -1)
const axes = (g: G, X: number, Y: number, W: number, H: number, ys: string[], xs: string[], xl: string) => {
  ys.forEach((s, i) => { const y = Y + (H * i) / (ys.length - 1); g.fillStyle = LINE; g.fillRect(X, y, W, 2); put(g, s, X - 16, y + 12, 34, DIM, 'right') })
  xs.forEach((s, i) => put(g, s, X + (W * i) / (xs.length - 1), Y + H + 42, 34, DIM, i ? 'right' : 'left')); put(g, xl, X + W / 2, Y + H + 78, 32, DIM, 'center')
}
const curve = (g: G, pts: [number, number][], c: string) => { g.strokeStyle = c; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); const l = pts.at(-1); if (l) { g.fillStyle = c; g.beginPath(); g.arc(l[0], l[1], 12, 0, 7); g.fill() } }

export class IonStats {
  loss: [number, number][] = []; energy: number[] = new Array(26).fill(0); density: number[] = new Array(16).fill(0); temp = 0; slow = 0; bin = 10
  private marks: [number, number][] = []; private shot = -1
  update(ions: IonLayer, now: number) {
    if (ions.sample !== this.shot) { this.shot = ions.sample; this.loss = [[0, 1]]; this.marks = []; this.slow = 0 }
    if (!ions.on) return
    const p = ions.points; let sum = 0, n = 0
    this.bin = Math.max(ions.set.keV / 3.2, 0.001); this.energy.fill(0); this.density.fill(0)
    for (let i = 0; i < p.length; i += 4) {
      const e = p[i + 3]; if (e < 0) continue
      sum += e; n++; this.energy[Math.min(25, Math.floor(e / this.bin))]++
      if (Math.abs(p[i]) < 0.8) this.density[Math.min(15, Math.floor(Math.hypot(p[i + 1], p[i + 2]) * 16))]++
    }
    if (n) this.temp = ((2 / 3) * sum) / n // temperature = 2/3 of the mean energy
    for (let b = 0; b < 16; b++) this.density[b] /= 2 * b + 1 // per unit volume, not per ring
    const ns = ions.seconds * 1e9; if (ns > this.loss.at(-1)![0]) this.loss.push([ns, ions.alive / ions.set.count])
    if (this.loss.length > 600) this.loss = this.loss.filter((_, i) => i % 2 === 0)
    this.marks.push([now, ions.seconds]); while (this.marks.length > 12) this.marks.shift()
    const [t0, s0] = this.marks[0]; this.slow = ions.seconds > s0 ? (now - t0) / (ions.seconds - s0) : 0 // measured, not assumed
  }
}
export function drawStrip(g: G, w: number, h: number, pl: Plant, view: View) {
  g.fillStyle = '#06090a'; g.fillRect(0, 0, w, h)
  const r = view.plasma ? view.r?.now : undefined, net = r ? power(r.net) : ['0.00', 'W'], is = r ? netIs(view.shot!, view.r!) : 'loss', [st, sub] = view.live || !view.shot || pl.note || !view.plasma ? pl.status : ['Replay', 'T+ ' + time(view.r!.t).join(' ')]
  const cold = !view.plasma && (pl.next || pl.warming), warm = pl.magnetT > 25, cells: [string, string, string, string][] = cold ? [['Vacuum', pascals(pl.pressure).split(' ')[0], pascals(pl.pressure).split(' ')[1] + ', needs 10⁻⁴ Pa', pl.pressure > 1e-4 ? ICE : GOOD], ['Magnets', pl.magnetT.toFixed(0), pl.warming ? `K, quench at ${quenchTemp(pl.field).toFixed(0)} K` : 'K, needs 25 K', pl.warming ? BAD : warm ? ICE : GOOD], ['Power bank', (pl.charge * 100).toFixed(0), '% charged', pl.charge < 1 ? ICE : GOOD]] : [[is === 'coasting' ? 'Coasting, not a gain' : 'Net electricity', net[0], is === 'coasting' ? `${net[1]}, dying plasma` : net[1], !r ? '#5b676d' : is === 'gain' ? GOOD : is === 'coasting' ? AMBER : BAD], ['Temperature', r ? (r.T >= 999.5 ? kev(r.T).split(' ')[0] : r.T < 0.0995 ? r.T.toFixed(2) : r.T.toFixed(1)) : '0.0', r ? `${kev(r.T).split(' ')[1]}, ${degrees(r.T)}` : 'keV', r ? HOT : '#5b676d'], ['Q, fusion / heating', r ? (Number.isFinite(r.Q) ? (r.Q < 0.01 ? '0.00' : r.Q >= 100 ? r.Q.toFixed(0) : r.Q.toFixed(2)) : '∞') : '0.00', 'above 1 is a gain', r ? INK : '#5b676d']]
  const cw = 370
  cells.forEach(([n, v, u, c], i) => { const x = i * cw + 26; if (i) { g.fillStyle = LINE; g.fillRect(i * cw, 26, 3, h - 52) } put(g, n, x, 66, 42, DIM, 'left', 600, cw - 40); put(g, v, x, 218, 150, c, 'left', 500, cw - 44); put(g, u, x, 288, 40, DIM, 'left', 600, cw - 40) })
  g.fillStyle = LINE; g.fillRect(3 * cw, 26, 3, h - 52); put(g, view.shot ? `Shot ${view.shot.id}` : 'No shots yet', 3 * cw + 26, 66, 42, DIM); put(g, st, 3 * cw + 26, 196, 92, pl.note ? AMBER : pl.running ? HOT : pl.next ? AMBER : GOOD, 'left', 600, w - 3 * cw - 46); put(g, sub, 3 * cw + 26, 288, 40, DIM)
}
const ROWS: [Knob | 'fuel', string][] = [['length', 'Plasma length'], ['beta', 'Beta'], ['T0', 'Starting temperature'], ['zeff', 'Impurity (Zeff)'], ['fuel', 'Fuel']]
export class ShotTablet {
  tab = 0
  draw(g: G, w: number, h: number, pl: Plant, view: View) {
    g.fillStyle = BG; g.fillRect(0, 0, w, h); tabs(g, ['Set up', 'Power', 'Result', 'Limits'], this.tab, w)
    if (this.tab === 0) {
      PRESETS.forEach((p, i) => key(g, p.name, 24 + i * 196, 118, 188, 72, i === pl.preset, pl.running))
      ROWS.forEach(([k, n], i) => { const y = 208 + i * 74; put(g, n, 34, y + 46, 40, DIM); put(g, k === 'fuel' ? pl.set.fuel : showKnob(k, pl.set[k]), 730, y + 47, 48, INK, 'right'); key(g, '−', 760, y, 112, 64, false, pl.running); key(g, '+', 884, y, 112, 64, false, pl.running) })
      const e = pl.expected; put(g, 'Expected', 34, 632, 36, DIM); put(g, e ? `${verdictText(e)[0]}${e.verdict === 'net' ? ', +' + power(e.now.net).join(' ') : ''}` : 'Working it out', 210, 633, 44, e ? (e.verdict === 'net' ? GOOD : e.verdict === 'held' ? INK : AMBER) : DIM, 'left', 600, w - 240)
      if (e) put(g, e.p.sealed ? `Heat leak off: climbs to ${degrees(e.now.T)}` : `needs ${time(e.first.tauNeeded).join(' ') || 'more heating'} of heat hold, gets ${time(e.first.tau).join(' ')}`, 210, 674, 32, DIM, 'left', 600, w - 240)
      return
    }
    if (this.tab === 3) {
      const r = pl.running ? pl.shot?.now : undefined, q = quenchTemp(pl.field), rows: [string, string, number, string][] = [
        ['Coil strain', `${pl.field.toFixed(1)} T`, pl.strain, 'bursts at 100%'], ['Magnet heat', `${pl.magnetT.toFixed(0)} K of ${q.toFixed(0)} K`, pl.field > 0.5 ? (pl.magnetT - COLD_K) / Math.max(q - COLD_K, 1) : 0, 'quenches at 100%'],
        ['Wall heat', `${Math.min(pl.hurt.T, 3695).toFixed(0)} K`, pl.hurt.heatShare, 'melts at 100%'], ['Plasma pressure', `beta ${(r?.beta ?? 0).toFixed(2)}`, r?.beta ?? 0, 'breaks out at 100%'] ]
      key(g, pl.unlocked ? 'Limits OFF' : 'Limits on', 24, 118, 470, 64, pl.unlocked); key(g, pl.leakOff ? 'Heat leak OFF' : 'Heat leak on', 506, 118, w - 530, 64, pl.leakOff, pl.running)
      rows.forEach(([n, v, f, what], i) => { const y = 190 + i * 122, c = f > 0.9 ? BAD : f > 0.7 ? AMBER : GOOD; put(g, n, 34, y + 40, 40); put(g, v, 400, y + 40, 40, DIM); put(g, `${(Math.min(f, 9.99) * 100).toFixed(0)}%`, w - 40, y + 42, 50, c, 'right'); g.fillStyle = LINE; g.fillRect(34, y + 58, w - 74, 20); g.fillStyle = c; g.fillRect(34, y + 58, (w - 74) * Math.min(1, Math.max(0, f)), 20); g.fillStyle = BAD; g.fillRect(34 + (w - 74) * 0.9, y + 54, 4, 28); put(g, what, 34, y + 106, 28, DIM) })
      return
    }
    const s = view.shot, rr = view.r
    if (!s || !rr) { put(g, 'No shot yet', w / 2, 360, 64, INK, 'center'); put(g, 'Quick start, then Fire', w / 2, 420, 42, DIM, 'center'); return }
    if (this.tab === 1) {
      const n = rr.now, rows: [string, number, string][] = [['Fusion', n.fusion, INK], ['Heating into plasma', n.heat, INK], ['Self-heating', n.alpha, INK], ['X-ray loss', -n.xray, INK], ['Leakage loss', -n.conduction, INK], ['Electricity made', n.gross, INK], ['Heater mains draw', -n.heat / 0.6, INK], [netIs(s, rr) === 'coasting' ? 'Coasting, not a gain' : 'Net electricity', n.net, { gain: GOOD, coasting: AMBER, loss: BAD }[netIs(s, rr)]]]
      rows.forEach(([l, v, c], i) => { const y = 164 + i * 58 + (i > 6 ? 14 : i > 4 ? 8 : 0); if (i === 5 || i === 7) { g.fillStyle = LINE; g.fillRect(34, y - 46, w - 68, 2) } put(g, l, 34, y, 40, i === 7 ? INK : DIM); put(g, power(v).join(' '), w - 40, y, 46, c, 'right') })
      put(g, `Neutrons ${sci(n.neutrons)} per s`, 34, 676, 34, DIM); put(g, 'Pumps, cooling not included', w - 40, 676, 34, DIM, 'right')
    } else {
      const [a, b] = view.live && pl.running ? [rr.ending === 'steady' ? 'Holding steady' : 'Burning', `Hold time ${time(rr.now.tau).join(' ')}, needs ${time(rr.now.tauNeeded).join(' ') || 'more heating'}`] : verdictText({ verdict: s.verdict, first: s.first, now: s.recs.at(-1)!.now })
      put(g, a, 34, 180, 66, view.live && pl.running ? INK : s.verdict === 'net' ? GOOD : AMBER); put(g, b, 34, 236, 38, DIM, 'left', 600, w - 70)
      const X = 118, Y = 290, W = w - X - 44, H = 290, end = Math.max(s.recs.at(-1)!.t, 1e-9), top = Math.max(s.peakT, 0.1); axes(g, X, Y, W, H, [top.toPrecision(3), '', '0'], ['0', time(end).join(' ')], 'plasma temperature (keV) over the shot')
      curve(g, s.recs.filter((q, i) => q.w <= view.w + 1e-6 && (i % 4 === 0 || s.recs.length < 400)).map((q) => [X + (W * q.t) / end, Y + H * (1 - q.now.T / top)]), HOT)
    }
  }
  tap(u: number, v: number, w: number, h: number, pl: Plant) {
    const t = tabAt(4, u, v); if (t >= 0) { this.tab = t; return }
    const x = u * w, y = v * h; if (this.tab === 3 && y > 112 && y < 190) { if (x < 500) pl.override(); else pl.seal(); return } if (this.tab) return
    if (y > 112 && y < 196) { const i = Math.floor((x - 20) / 196); if (i >= 0 && i < 5) pl.load(i); return }
    const r = Math.floor((y - 204) / 74); if (r < 0 || r > 4 || x < 754) return
    const d = x > 878 ? 1 : -1, k = ROWS[r][0]; if (k === 'fuel') pl.fuel(d); else { void LIMITS; pl.change(k, fromDial(k, toDial(k, pl.set[k]) + d * (k === 'beta' ? 0.0526316 : 0.04))) }
  }
}
const MAP = { x: 24, y: 512, w: 616, h: 158 }, CAMSPOT = [[0, 0.93], [-1.42, 0.74], [2.95, 0.5], [0.3, 1.4]]
const mx = (x: number) => MAP.x + MAP.w * (x / 9.6 + 0.5), mz = (z: number) => MAP.y + MAP.h * (z / 2.95 + 0.4)
/** Where the live camera picture sits on the tablet, in tablet pixels. */
export const VIDEO = { x: 24, y: 112, w: 616, h: 385 }
export class RobotTablet {
  tab = 0; chart = 0
  draw(g: G, w: number, h: number, r: Robot, active: number, ions: IonLayer, st: IonStats, weight: number) {
    g.fillStyle = BG; g.fillRect(0, 0, w, h); tabs(g, ['Robot', 'Ions'], this.tab, w)
    if (this.tab === 0) {
      g.fillStyle = '#000'; g.fillRect(VIDEO.x, VIDEO.y, VIDEO.w, VIDEO.h) // the live picture is laid over this
      g.strokeStyle = '#4a575e'; g.lineWidth = 4; g.beginPath(); g.roundRect(mx(-4.5), mz(-1), mx(4.5) - mx(-4.5), mz(1) - mz(-1), 24); g.stroke()
      if (ions.on) { g.fillStyle = 'rgba(255,92,157,.32)'; g.strokeStyle = HOT; g.lineWidth = 3; g.beginPath(); g.ellipse(mx(0), mz(0), mx(PLASMA.half) - mx(0), mz(PLASMA.radius) - mz(0), 0, 0, 7); g.fill(); g.stroke() }
      CAMSPOT.forEach(([x, z], i) => { g.fillStyle = i === active ? INK : '#26323a'; g.beginPath(); g.arc(mx(x), mz(z), 21, 0, 7); g.fill(); put(g, String(i + 1), mx(x), mz(z) + 11, 30, i === active ? '#0b0f11' : INK, 'center') })
      g.save(); g.translate(mx(r.pos.x), mz(r.pos.z)); g.rotate(-r.yaw); g.fillStyle = 'rgba(255,182,72,.25)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-40, -66); g.lineTo(40, -66); g.fill(); g.fillStyle = AMBER; g.beginPath(); g.moveTo(0, -22); g.lineTo(16, 15); g.lineTo(-16, 15); g.fill(); g.restore()
      const { plasma, wall } = r.gaps(); ([['To plasma', plasma, ions.on], ['To wall', wall, true], ['Along axis', r.pos.x * r.cm, true]] as const).forEach(([n, v, ok], i) => { const y = 112 + i * 130; put(g, n, 668, y + 32, 36, DIM); put(g, ok ? (Math.abs(v) >= 99.5 ? v.toFixed(0) : v.toFixed(1)) + ' cm' : 'none', 668, y + 100, 68, i === 0 && ok && plasma < 0.45 * wall ? AMBER : INK, 'left', 500, 330) })
      put(g, active === 4 ? 'You have control' : `Showing camera ${active + 1}`, 668, 556, 36, active === 4 ? GOOD : AMBER, 'left', 600, 330); put(g, active === 4 ? 'Tap a number to' : 'Move a stick to', 668, 604, 30, DIM); put(g, active === 4 ? 'see that camera' : 'fly the robot', 668, 642, 30, DIM)
      return
    }
    if (!ions.on) { put(g, 'No plasma', w / 2, 360, 64, INK, 'center'); put(g, 'Ions appear when you fire a shot', w / 2, 420, 42, DIM, 'center'); return }
    const X = 118, Y = 300, W = w - X - 44, H = h - Y - 100
    if (this.chart === 0) {
      const end = Math.max(20, ions.seconds * 1e9); put(g, ions.alive.toLocaleString('en'), 30, 204, 92, INK, 'left', 500); put(g, `of ${ions.set.count.toLocaleString('en')} still inside`, w - 40, 200, 42, DIM, 'right')
      axes(g, X, Y, W, H, ['100%', '50%', '0'], ['0', end.toFixed(0) + ' ns'], 'ion clock, tap for more charts'); curve(g, st.loss.map(([t, f]) => [X + (W * t) / end, Y + H * (1 - f)]), HOT)
    } else {
      const e = this.chart === 1, d = e ? st.energy : st.density, top = Math.max(...d, 1), cm = ions.set.radius * 100
      put(g, e ? `${st.temp.toPrecision(3)} keV` : 'Mid-plane', 30, 204, 92, INK, 'left', 500); put(g, e ? 'measured from these ions' : 'ions per unit volume', w - 40, 200, 42, DIM, 'right')
      axes(g, X, Y, W, H, e ? ['', '', ''] : ['peak', '', '0'], ['0', e ? `${(st.bin * 26).toPrecision(3)} keV` : `${cm.toPrecision(3)} cm`], e ? 'energy of each ion' : 'distance from the axis')
      g.fillStyle = e ? AMBER : ICE; const bw = W / d.length; d.forEach((v, i) => { const y = (H * v) / top; g.beginPath(); g.roundRect(X + i * bw + 3, Y + H - y, bw - 6, y, [Math.min(6, y), Math.min(6, y), 0, 0]); g.fill() })
    }
    put(g, `1 dot = ${sci(weight)} real ions, sampled at ${ions.set.keV.toPrecision(3)} keV`, 34, 256, 34, DIM)
  }
  /** Returns a camera number when the tap was on the map, otherwise -1. */
  tap(u: number, v: number, w: number, h: number) { const t = tabAt(2, u, v); if (t >= 0) { this.tab = t; return -1 } if (this.tab) { this.chart = (this.chart + 1) % 3; return -1 } return CAMSPOT.findIndex(([x, z]) => Math.hypot(u * w - mx(x), v * h - mz(z)) < 36) }
}
