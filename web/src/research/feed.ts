// Current research, read live from the open OpenAlex catalogue. Titles and abstracts only; nothing here changes the physics.
// A paper that seems to report a longer plasma than a record is flagged, and the operator decides whether to accept it.
import { RECORDS, type RealRecord } from './records'
import bundled from './papers.json'
export interface Paper { title: string; date: string; venue: string; url: string; topic: RealRecord['id']; seconds: number; quote: string }
export interface Library { papers: Paper[]; fetched: string; live: boolean }
type Work = { title: string | null; publication_date: string; doi: string | null; primary_location?: { source?: { display_name?: string } | null } | null; abstract_inverted_index?: Record<string, number[]> | null }
const TOPICS: { id: RealRecord['id']; q: string }[] = [
  { id: 'frc', q: '"field-reversed configuration"' },
  { id: 'any', q: '(tokamak OR stellarator) AND ("long pulse" OR "long-pulse" OR "plasma duration")' } ]
const UNCHECKED = /zenodo|10\.21203|preprints|10\.31219|10\.6084|vixra/i // self-published archives with no review
export const link = (q: string, today: string, from: string) => `https://api.openalex.org/works?filter=${encodeURIComponent(`title_and_abstract.search:${q},from_publication_date:${from},to_publication_date:${today}`)}&sort=publication_date:desc&per-page=25&select=title,publication_date,doi,primary_location,abstract_inverted_index`
const words = (a?: Record<string, number[]> | null) => { const out: string[] = []; for (const [w, at] of Object.entries(a ?? {})) for (const i of at) out[i] = w; return out.join(' ') }
/** Longest plasma duration a text claims was achieved, in seconds, with the sentence it came from. */
export function claimed(text: string): { seconds: number; quote: string } {
  let best = { seconds: 0, quote: '' }
  for (const s of text.split(/(?<=[a-z)\]]\.)\s+(?=[A-Z])/)) {
    if (!/sustain|steady|pulse|duration|lifetime|discharge|held|maintain/i.test(s) || !/achiev|record|reach|demonstrat|up to|sustained|maintained|lasting|obtained|realized/i.test(s) || /\bwill\b|design(ed)? (for|to)|aim|target of|planned|goal|simulat|\bITER\b|DEMO|confinement time/i.test(s)) continue
    for (const m of s.matchAll(/(\d[\d,]*(?:\.\d+)?)[\s\u2009-]*(ms|milliseconds?|s|sec|seconds?|min|minutes?|h|hours?)\b(?![\w/−^-])/g)) {
      const u = m[2], v = parseFloat(m[1].replace(/,/g, '')) * (/^m(s|illi)/.test(u) ? 1e-3 : /^s/.test(u) ? 1 : /^min/.test(u) ? 60 : 3600)
      if (v > best.seconds) best = { seconds: v, quote: s.trim().slice(0, 260) }
    }
  }
  return best
}
export function read(works: Work[], topic: RealRecord['id']): Paper[] {
  return works.filter((w) => w.title && w.doi && !UNCHECKED.test(w.doi)).map((w) => ({ title: w.title!.replace(/<[^>]+>/g, ''), date: w.publication_date, venue: w.primary_location?.source?.display_name ?? 'journal not listed', url: w.doi!, topic, ...claimed(words(w.abstract_inverted_index)) }))
}
export async function fetchPapers(get: typeof fetch = fetch, now = new Date()): Promise<Library> {
  const day = (d: Date) => d.toISOString().slice(0, 10), from = new Date(now.getTime() - 400 * 864e5), lists = await Promise.all(TOPICS.map(async (t) => { const r = await get(link(t.q, day(now), day(from))); if (!r.ok) throw new Error('catalogue answered ' + r.status); return read(((await r.json()) as { results: Work[] }).results, t.id) }))
  return { papers: lists.flat().sort((a, b) => b.date.localeCompare(a.date)), fetched: now.toISOString(), live: true }
}
export type Accepted = { id: RealRecord['id']; seconds: number; url: string; holder: string; when: string }
const KEY = 'fusion-research', store = { get: () => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} } }, set: (v: unknown) => { try { localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* private window: works without it */ } } }
export class Research {
  lib: Library = { ...(bundled as { papers: Paper[]; fetched: string }), live: false }; problem = ''; busy = false
  private accepted: Accepted[] = []; private ignored: string[] = []
  constructor(private changed: () => void, online = true) {
    const s = store.get(); this.accepted = s.accepted ?? []; this.ignored = s.ignored ?? []
    if (s.lib && s.lib.fetched > this.lib.fetched) this.lib = s.lib
    if (online && (!this.lib.live || Date.now() - Date.parse(this.lib.fetched) > 864e5)) void this.refresh() // at most once a day by itself
  }
  private save() { store.set({ lib: this.lib.live ? this.lib : undefined, accepted: this.accepted, ignored: this.ignored }) }
  async refresh() { if (this.busy) return; this.busy = true; this.changed(); try { this.lib = await fetchPapers(); this.problem = ''; this.save() } catch { this.problem = 'Live updates blocked on this page' } this.busy = false; this.changed() }
  get records(): RealRecord[] { return RECORDS.map((r) => { const a = this.accepted.filter((q) => q.id === r.id && q.seconds > r.seconds).sort((p, q) => q.seconds - p.seconds)[0]; return a ? { ...r, seconds: a.seconds, holder: a.holder, when: a.when, url: a.url, note: 'You accepted this from a paper.' } : r }) }
  /** Papers that seem to beat a record and have not been judged yet. */
  get claims() { return this.lib.papers.filter((p) => p.seconds > this.records.find((r) => r.id === p.topic)!.seconds * 1.001 && !this.ignored.includes(p.url)) }
  accept(p: Paper) { this.accepted.push({ id: p.topic, seconds: p.seconds, url: p.url, holder: p.title.slice(0, 60), when: p.date }); this.save(); this.changed() }
  ignore(p: Paper) { this.ignored.push(p.url); this.save(); this.changed() }
}
