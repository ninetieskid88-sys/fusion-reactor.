import { DT, EXACT, IONS, LIVE, STEPS, model, type Model } from './real'
export type RealAsk = { id: 'shot'; k: number; vth: number; seed: number } | { id: 'leak'; x: number; seed: number } | { id: 'stop' }
export type RealReply = { id: 'shot'; kept: number; done: number } | { id: 'leak'; x: number; off: number; give: number; ions: number } | { id: 'fail'; why: string }
let m: Model | null = null, run = 0
const say = (r: RealReply) => (self as unknown as Worker).postMessage(r), rest = () => new Promise((f) => setTimeout(f))
self.onmessage = async ({ data: d }: MessageEvent<RealAsk>) => {
  const me = ++run; if (d.id === 'stop') return
  try {
    m ??= await model(); if (me !== run) return; m.seed(d.seed)
    if (d.id === 'shot') {
      m.load(IONS, d.k, d.vth); const n = 100
      for (let i = 1; i <= n; i++) { const kept = m.follow(0, IONS, STEPS / n, DT, 0) / IONS; say({ id: 'shot', kept, done: i / n }); await rest(); if (me !== run) return }
    } else {
      const at = m.memory.buffer.byteLength - 64, out = new Float64Array(m.memory.buffer, at, 3), q = EXACT[d.x].watched; out.fill(0)
      for (;;) { m.wander(d.x, LIVE.h, LIVE.group, Math.round(2 / LIVE.h), 1, 1, at); const n = out[2], a = out[0] / n; say({ id: 'leak', x: d.x, off: a / q - 1, give: Math.sqrt((out[1] / n - a * a) / n) / q, ions: n * LIVE.group }); await rest(); if (me !== run) return }
    }
  } catch (e) { say({ id: 'fail', why: String((e as Error)?.message ?? e).slice(0, 120) }) }
}
