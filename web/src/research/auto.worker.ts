import { run, type Batch, type Campaign } from './campaign'
export type Order = { c: Campaign; seed: number; at: number }
export type News = { done: false; fired: number } | { done: true; c: Campaign; b: Batch }
const say = (m: News) => (self as unknown as Worker).postMessage(m)
self.onmessage = ({ data: { c, seed, at } }: MessageEvent<Order>) => {
  let last = performance.now(), n = 0; const end = last + 8000 // one batch is eight seconds of flat-out work
  const b = run(c, seed, Infinity, at, 'page', (b) => { if (++n & 7) return false; const t = performance.now(); if (t - last > 250) { last = t; say({ done: false, fired: b.fired }) } return t > end })
  say({ done: true, c, b })
}
