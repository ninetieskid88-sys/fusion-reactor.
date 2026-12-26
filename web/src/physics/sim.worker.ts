import { Shot, preview, type Ending, type Params, type Rates, type Verdict } from './power'
export type Snap = { t: number; now: Rates; n: number; p: Params; ending: Ending; verdict: Verdict; peakT: number; bestQ: number; slow: number; first: Rates }
export type Ask = { id: 'start'; p: Params } | { id: 'advance'; wall: number; B: number; heat: number; scram: boolean; boost: number } | { id: 'preview'; p: Params }
export type Reply = { id: 'state'; s: Snap; trace: number[] } | { id: 'preview'; s: Snap }
let shot: Shot | null = null, first: Rates
const snap = (s: Shot, f: Rates, slow: number): Snap => ({ t: s.t, now: s.now, n: s.n, p: s.p, ending: s.ending, verdict: s.verdict, peakT: s.peakT, bestQ: s.bestQ, slow, first: f })
const say = (r: Reply) => (self as unknown as Worker).postMessage(r)
self.onmessage = ({ data: d }: MessageEvent<Ask>) => {
  if (d.id === 'preview') { const f = new Shot(d.p).now; say({ id: 'preview', s: snap(preview(d.p), f, 0) }); return }
  if (d.id === 'start') { shot = new Shot(d.p); first = shot.now; say({ id: 'state', s: snap(shot, first, 1), trace: [0, shot.T] }); return }
  if (!shot) return
  if (d.scram && !shot.scrammed) shot.scram()
  shot.adjust(shot.scrammed ? { B: d.B } : { B: d.B, heat: d.heat })
  // slow time so one heat-loss time takes about 2.5 real seconds; never faster than real time, unless the plasma is steady and the operator fast-forwards
  const r = shot.now, rate = shot.ending === 'steady' ? d.boost : Math.min(1, r.W / (r.conduction + r.xray) / 2.5)
  shot.advance(d.wall * rate)
  say({ id: 'state', s: snap(shot, first, 1 / rate), trace: [shot.t, shot.T] })
}
