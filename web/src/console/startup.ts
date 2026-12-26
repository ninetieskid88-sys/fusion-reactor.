// The start-up board: what each system is doing, and what it takes on a real machine.
import { COLD_K } from '../physics/hazards'
import type { Plant } from './plant'
type G = CanvasRenderingContext2D
const F = '"Barlow","DIN Alternate","Roboto","Segoe UI",system-ui,sans-serif'
export const pascals = (p: number) => { const e = Math.floor(Math.log10(p) + 1e-9); return p >= 1000 ? `${(p / 1000).toFixed(0)} kPa` : p >= 1 ? `${p.toPrecision(2)} Pa` : `10${[...String(e)].map((c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c])).join('')} Pa` }
export function drawStart(g: G, x: number, y: number, w: number, h: number, p: Plant) {
  g.fillStyle = '#0a0f12'; g.fillRect(x, y, w, h)
  const k = h / 430, put = (s: string, X: number, Y: number, px: number, c: string, a: CanvasTextAlign = 'left', max?: number) => { g.font = `600 ${px * k}px ${F}`; g.textAlign = a; g.textBaseline = 'alphabetic'; g.fillStyle = c; g.fillText(s, X, Y, max) }
  put(p.next ? 'Starting up' : 'Ready to fire', x + 12 * k, y + 36 * k, 32, p.next ? '#ffb648' : '#7fe3a8'); if (p.auto && p.next) put('Start up again to skip', x + w - 12 * k, y + 34 * k, 22, '#93a1a8', 'right', w - 190 * k)
  const rows: [string, string, number, string][] = [
    ['Vacuum', pascals(p.pressure), (5 - Math.log10(p.pressure)) / 9, 'hours to days'], ['Magnets', `${p.magnetT.toFixed(0)} K`, (293 - p.magnetT) / (293 - COLD_K), 'days to weeks'],
    ['Power bank', `${(p.charge * 100).toFixed(0)}%`, p.charge, 'seconds to minutes'], ['Field', `${p.field.toFixed(1)} T`, p.field / p.set.B, 'minutes to hours'], ['Fuel gas', `${(p.gas * 100).toFixed(0)}%`, p.gas, 'under a second'] ]
  const rh = (h - 88 * k) / rows.length
  rows.forEach(([n, v, f, real], i) => {
    const Y = y + 50 * k + i * rh, done = f > 0.985; g.fillStyle = '#131b20'; g.beginPath(); g.roundRect(x + 6 * k, Y, w - 12 * k, rh - 7 * k, 8 * k); g.fill()
    put(n, x + 20 * k, Y + rh * 0.52, 26, '#eef3f5'); put(v, x + w * 0.5, Y + rh * 0.52, 30, done ? '#7fe3a8' : '#8fd0ff', 'right'); put(`real machine: ${real}`, x + w - 20 * k, Y + rh * 0.5, 21, '#93a1a8', 'right', w * 0.44)
    g.fillStyle = '#26323a'; g.fillRect(x + 20 * k, Y + rh * 0.66, w - 40 * k, 6 * k); g.fillStyle = done ? '#7fe3a8' : '#8fd0ff'; g.fillRect(x + 20 * k, Y + rh * 0.66, (w - 40 * k) * Math.min(1, Math.max(0, f)), 6 * k)
  })
  put('Times here are shortened. The order is real.', x + 12 * k, y + h - 12 * k, 21, '#93a1a8')
}
