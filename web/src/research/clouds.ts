// Pull from every cloud: Claude's cloud computer, GitHub's and Kaggle's.
// GitHub is where they meet. A free GitHub computer runs experiments, collects Kaggle's, and saves one file, clouds.json.
//   Anywhere but claude.ai: this page reads that file straight from GitHub.
//   On claude.ai: pages may not reach other sites, so a helper task on Claude's cloud copies the file into the page's database.
// Everything read here is data from outside: it is checked, and only ever shown as plain text.
import type { Auto } from './auto'
import { good } from './auto'
import type { Batch, Campaign } from './campaign'
export const REPO = 'ninetieskid88-sys/fusion-reactor.', FILE = `https://raw.githubusercontent.com/${REPO}/cloud-results/clouds.json`, RUNS_PAGE = `https://github.com/${REPO}/actions`
export type Name = 'claude' | 'github' | 'kaggle'
export interface Test { id: string; name: string; ok: boolean; result: string }
export interface Targets { cylinder: number; frc: number; ion_classical: number }
export interface Run { id: string; date: string; where: Name; title: string; note: string; evidence_level: number; passed: boolean | null; ions: number; size: string; tests: Test[]; targets?: Targets; kept?: number; microseconds?: number; finding?: string }
export interface Cloud { at: string; ok: boolean; note: string; campaign?: Campaign; log: Batch[]; runs: Run[] }
export interface Clouds { v: 1; updated: string; clouds: Partial<Record<Name, Cloud>> }
type DB = { doc(p: string): { onSnapshot(f: (s: { exists: boolean; data(): unknown }) => void, e: () => void): void } }
type MCP = { callTool(server: string, tool: string, input: unknown): Promise<unknown> }
const str = (v: unknown, n = 200) => (typeof v === 'string' ? v.slice(0, n) : ''), num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0), arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []), obj = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
const NAMES: Name[] = ['claude', 'github', 'kaggle']
export function readRun(v: unknown): Run | null {
  const r = obj(v), where = NAMES.find((n) => n === r.where), T = obj(r.targets); if (!where || !str(r.id) || Number.isNaN(Date.parse(str(r.date)))) return null
  return { id: str(r.id), date: str(r.date), where, title: str(r.title), note: str(r.note, 300), finding: str(r.finding, 600) || undefined, evidence_level: num(r.evidence_level), passed: typeof r.passed === 'boolean' ? r.passed : null, ions: num(r.ions), size: str(r.size), kept: typeof r.kept === 'number' ? r.kept : undefined, microseconds: num(r.microseconds),
    tests: arr(r.tests).map(obj).map((t) => ({ id: str(t.id), name: str(t.name), ok: t.ok === true, result: str(t.result) })), targets: num(T.frc) && num(T.cylinder) && num(T.ion_classical) ? { frc: num(T.frc), cylinder: num(T.cylinder), ion_classical: num(T.ion_classical) } : undefined }
}
const okBatch = (v: unknown): v is Batch => { const b = v as Batch; return !!b && ['fired', 'checks', 'passed', 'at', 'n'].every((k) => typeof (b as unknown as Record<string, unknown>)[k] === 'number') && Array.isArray(b.news) && b.news.every((n) => typeof n === 'string') && Array.isArray(b.sample) && b.sample.every((t) => t?.p && typeof t.leak === 'number' && typeof t.p.radius === 'number') }
/** Check a clouds file. Returns null if it is not one. */
export function readClouds(v: unknown): Clouds | null {
  const d = obj(v), c = obj(d.clouds); if (d.v !== 1 || Number.isNaN(Date.parse(str(d.updated)))) return null
  const out: Clouds = { v: 1, updated: str(d.updated), clouds: {} }
  for (const n of NAMES) { if (!c[n]) continue; const q = obj(c[n]); out.clouds[n] = { at: str(q.at), ok: q.ok === true, note: str(q.note), campaign: good(q.campaign) ? { ...q.campaign, log: [] } : undefined, log: arr(q.log).filter(okBatch).map((b) => ({ ...b, where: n === 'claude' ? 'cloud' : n })), runs: arr(q.runs).map(readRun).filter((r): r is Run => !!r) } }
  return out
}
const bundled = Object.values(import.meta.glob('../../../runs/*/manifest.json', { eager: true, import: 'default' })).map(readRun).filter((r): r is Run => !!r)
export class CloudLink {
  data: Clouds | null = null; busy = false; said = ''; helper = ''; private db = false; private mcp: MCP | null = null; private asked = 0
  constructor(private auto: Auto, private changed: () => void, online = true, private get: typeof fetch = (...a) => fetch(...a)) { if (online) void this.join() }
  /** Results of the detailed simulations from everywhere, newest first. */
  get runs() { const all = new Map<string, Run>(); for (const r of [...bundled, ...NAMES.flatMap((n) => this.data?.clouds[n]?.runs ?? [])]) all.set(r.id, r); return [...all.values()].filter((r) => r.size !== 'quick').sort((a, b) => Date.parse(b.date) - Date.parse(a.date)) }
  private take(d: Clouds) { if (this.data && Date.parse(d.updated) < Date.parse(this.data.updated)) return false; const isNew = d.updated !== this.data?.updated; this.data = d; this.auto.others = (['github', 'kaggle'] as const).flatMap((n) => { const c = d.clouds[n]; return c?.campaign ? [{ campaign: c.campaign, log: c.log }] : [] }); return isNew }
  /** The button. */
  async pull() {
    if (this.busy) return; this.busy = true; this.said = 'Asking every cloud...'; this.changed()
    try {
      const r = await this.get(`${FILE}?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(20000) })
      if (r.status === 404) this.said = 'GitHub has no results saved yet.'
      else if (!r.ok) this.said = `GitHub answered with error ${r.status}. Try again in a minute.`
      else { const d = readClouds(await r.json()); this.said = !d ? 'GitHub sent something this page could not read.' : this.take(d) ? 'New results loaded.' : 'You already have the latest.' }
    } catch { this.said = await this.ask() }
    this.busy = false; this.changed()
  }
  /** On claude.ai: start the helper task, which copies GitHub's file into the page's database. */
  private async ask(): Promise<string> {
    if (!this.db) return 'Could not reach GitHub. Check your internet and try again.'
    if (Date.now() - this.asked < 300000) return 'Already fetching. New results appear here by themselves, usually within a few minutes.'
    if (!this.mcp || !this.helper) return 'This page cannot reach GitHub, and its helper is not available here. Showing the last results it was given.'
    try { await this.mcp.callTool('Claude Code Remote', 'fire_trigger', { trigger_id: this.helper }); this.asked = Date.now(); return 'Claude is fetching them from GitHub. They appear here by themselves, usually within a few minutes.' }
    catch (e) { return `The helper did not start (${str(obj(e).message, 120) || str(obj(e).code) || 'no reason given'}). Showing the last results.` }
  }
  private async join() {
    try {
      const use = (window as unknown as { claude?: { use(n: string): Promise<unknown> } }).claude; if (!use) return
      void use.use('mcp').then((m) => { this.mcp = m as MCP | null; this.changed() }).catch(() => {})
      const db = (await use.use('db')) as DB | null; if (!db) return; this.db = true
      db.doc('clouds/helper').onSnapshot((s) => { this.helper = s.exists ? str(obj(s.data()).trigger) : '' }, () => {})
      db.doc('clouds/latest').onSnapshot((s) => { const d = s.exists ? readClouds(s.data()) : null; if (d && this.take(d)) { if (this.asked) this.said = 'New results loaded.'; this.asked = 0 } this.changed() }, () => {})
    } catch { /* not on claude.ai */ }
  }
}
