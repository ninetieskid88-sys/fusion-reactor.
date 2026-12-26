// Full auto on the page: runs experiments in the background while the page is open, and shows what the cloud has found.
import { fresh, merge, type Batch, type Campaign } from './campaign'
import type { News, Order } from './auto.worker'
import AutoWorker from './auto.worker?worker&inline'
import bundled from './campaign.json'
type Snap = { exists: boolean; id: string; data(): Record<string, unknown> | undefined }
type DB = { doc(p: string): { onSnapshot(f: (s: Snap) => void, e: () => void): void }; collection(p: string): { orderBy(f: string, d: string): { limit(n: number): { onSnapshot(f: (q: { docs: Snap[] }) => void, e: () => void): void } } } }
const KEY = 'fusion-auto', KEEP = 60
export const good = (c: unknown): c is Campaign => { const q = c as Campaign; return !!q && typeof q.fired === 'number' && typeof q.cells === 'object' && Object.values(q.cells).every((t) => t?.p && typeof t.leak === 'number' && typeof t.p.radius === 'number') }
export class Auto {
  on = false; mine: Campaign = fresh(); cloud: Campaign = bundled.now as unknown as Campaign; cloudLog: Batch[] = bundled.log as unknown as Batch[]; live = false; speed = 0; now = 0
  /** What the other clouds have found, set by clouds.ts. Each counts its own experiments, so the totals add up. */
  others: { campaign: Campaign; log: Batch[] }[] = []
  private worker: Worker | null = null; private t0 = 0
  constructor(private changed: (found: Batch | null) => void, private persist = true) { if (persist) try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (good(s) && Array.isArray(s.log)) this.mine = s } catch { /* starts again */ } void this.join() }
  /** Everything known: every cloud's designs and this page's. */
  get all() { return this.others.reduce((a, o) => merge(a, o.campaign), merge(this.cloud, this.mine)) }
  get fired() { return this.cloud.fired + this.mine.fired + this.now + this.others.reduce((a, o) => a + o.campaign.fired, 0) }
  get log() { return [...this.cloudLog, ...this.others.flatMap((o) => o.log), ...this.mine.log].sort((a, b) => b.at - a.at) }
  start() { if (this.on) return; this.on = true; this.next(); this.changed(null) }
  stop() { this.on = false; this.worker?.terminate(); this.worker = null; this.now = this.speed = 0; this.changed(null) } // a half-finished batch is dropped
  private next() {
    if (!this.on) return
    if (!this.worker) { this.worker = new AutoWorker(); this.worker.onmessage = ({ data: m }: MessageEvent<News>) => {
      if (!m.done) { this.now = m.fired; this.speed = m.fired / Math.max(0.1, (performance.now() - this.t0) / 1000); this.changed(null); return }
      const { cells, ...rest } = m.c, own: Campaign = { ...rest, cells: {}, log: this.mine.log }
      for (const [k, t] of Object.entries(cells)) if (!this.cloud.cells[k] || t.score > this.cloud.cells[k].score) own.cells[k] = t // keep only what the cloud does not have
      const top = this.mine.log.at(-1); own.fired = this.mine.fired + m.b.fired; own.checks = this.mine.checks + m.b.checks; own.passed = this.mine.passed + m.b.passed
      if (top && m.b.at - top.at < 300000 && top.n === this.mine.batches) { own.batches = this.mine.batches; own.log = [...this.mine.log.slice(0, -1), { ...top, fired: top.fired + m.b.fired, checks: top.checks + m.b.checks, passed: top.passed + m.b.passed, best: Math.max(top.best, m.b.best), news: [...m.b.news, ...top.news].slice(0, 8), sample: [...m.b.sample.slice(0, 4), ...top.sample].slice(0, 16) }] }
      else { own.batches = this.mine.batches + 1; own.log = [...this.mine.log, { ...m.b, n: own.batches }].slice(-KEEP) } // five minutes to a log entry
      own.since = this.mine.since || m.b.at; own.at = Date.now(); this.mine = own; this.now = 0
      if (this.persist) try { localStorage.setItem(KEY, JSON.stringify(own)) } catch { /* private window: works without it */ }
      this.changed(m.b); this.next() } }
    const c = this.all; this.t0 = performance.now(); this.worker.postMessage({ c: { ...c, log: [] }, seed: Math.floor(Math.random() * 2 ** 32), at: Date.now() } satisfies Order)
  }
  private async join() { // the database that comes with the page on claude.ai; elsewhere the bundled results are shown
    try {
      const db = await (window as unknown as { claude?: { use(n: string): Promise<DB | null> } }).claude?.use('db'); if (!db) return
      db.doc('campaign/now').onSnapshot((s) => { const d = s.data(); if (s.exists && good(d) && d.fired >= this.cloud.fired) { this.cloud = { ...d, log: [] }; this.live = true; this.changed(null) } }, () => (this.live = false))
      db.collection('log').orderBy('n', 'desc').limit(60).onSnapshot((q) => { const l = q.docs.map((s) => s.data() as unknown as Batch).filter((b) => b && Array.isArray(b.sample) && Array.isArray(b.news)); if (l.length) { this.cloudLog = l; this.changed(null) } }, () => {})
    } catch { /* no database here */ }
  }
}
