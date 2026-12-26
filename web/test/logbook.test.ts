import { describe, expect, it, vi } from 'vitest'
import { Archive, append, heldQ, netIs, VERSION, type ShotRecord } from '../src/console/recorder'
import { PRESETS, Shot } from '../src/physics/power'
import { Logbook, entry, goodEntry, judge, table } from '../src/research/logbook'
const shoot = (i: number, id: number): ShotRecord => {
  const p = PRESETS[i].p, s = new Shot(p), first = s.now, r: ShotRecord = { id, date: 1.79e12 + id, name: PRESETS[i].name, p, first, n: s.n, recs: [], samples: [], events: [{ w: 0, label: 'x' }], verdict: s.verdict, peakT: 0, bestQ: 0, star: false, version: VERSION, wins: [] }
  for (let k = 0; k < 300; k++) { append(r, { w: k / 10, t: s.t, now: s.now, field: p.B, slow: 1, ending: s.ending }); if (!s.over) s.advance(Math.max(s.now.tau, 1e-9) / 5) } r.verdict = s.verdict; r.peakT = s.peakT; r.bestQ = s.bestQ; return r
}
const named = (n: string) => PRESETS.findIndex((p) => p.name === n)
describe('lab book', () => {
  it('labels each kind of shot honestly', () => {
    const P = (n: string) => PRESETS[named(n)].p, ok = { ...P('Honest try') }
    expect(judge(P('The dream')).kind).toBe('hypothetical'); expect(judge(P('Big iron')).kind).toBe('unreal'); expect(judge(ok).kind).toBe('model')
    expect(judge({ ...ok, sealed: true }).kind).toBe('impossible'); expect(judge({ ...ok, B: 30 }).kind).toBe('broken'); expect(judge(ok, 2e7).kind).toBe('broken')
  })
  it('keeps the settings and results, stays small, and survives storage', () => {
    for (let i = 0; i < PRESETS.length; i++) { const s = shoot(i, i + 1), e = entry(s, 'abc'), text = JSON.stringify(e); expect(text.length).toBeLessThan(20000); expect(goodEntry(JSON.parse(text))).toBe(true); expect(e.settings).toEqual(s.p); expect(e.curve['net W'].length).toBe(80); expect(e.curve['net W'].at(-1)).toBeCloseTo(+s.recs.at(-1)!.now.net.toPrecision(4), 0) }
    expect(entry(shoot(named('The dream'), 1), 'a').bestNet).toBeGreaterThan(0); const fizzle = entry(shoot(named('Honest try'), 1), 'a'); expect(fizzle.bestNet).toBeNull(); expect(fizzle.kind).toBe('model'); expect(fizzle.leakVsClassical).toBeGreaterThan(10)
  })
  it('refuses damaged entries and makes one row a shot', () => {
    expect(goodEntry(null)).toBe(false); expect(goodEntry({ v: 1, shot: 1 })).toBe(false); expect(table([entry(shoot(0, 1), 'a')]).split('\n').length).toBe(2)
  })
  it('saves old shots, the shot in progress, and deleted ones, each only once', async () => {
    const wrote: Record<string, { running?: boolean; removed?: boolean; lines?: { did: string }[] }> = {}; let n = 0, broken = false
    const db = { doc: (p: string) => ({ set: async (v: object) => { if (broken) throw new Error('no'); n++; wrote[p] = v } }), collection: () => ({ orderBy: () => ({ limit: () => ({ onSnapshot() {} }) }) }) }
    vi.stubGlobal('window', { claude: { use: async () => db } })
    const a = new Archive(() => {}, false); a.shots = [shoot(0, 1), shoot(2, 2)]
    const b = new Logbook(a, () => {}, true, false, 0), set = PRESETS[0].p, tick = async () => { b.step(5, set); await new Promise((r) => setTimeout(r, 5)) }; a.onremove = (s) => b.remove(s)
    await tick(); expect(Object.keys(wrote).filter((k) => k.startsWith('shots/')).length).toBe(2); const was = n; await tick(); expect(n).toBe(was)
    a.begin(shoot(3, 3)); await tick(); expect(wrote[`shots/${b.device}-00003`].running).toBe(true); a.finish(); await tick(); expect(wrote[`shots/${b.device}-00003`].running).toBe(false)
    a.picked = a.shots[0]; a.remove(); await tick(); expect(wrote[`shots/${b.device}-00001`].removed).toBe(true); expect(b.state).toBe('joined')
    expect(Object.entries(wrote).find(([k]) => k.startsWith('journal/'))![1].lines![0].did).toMatch(/Deleted shot 1/)
    broken = true; b.note('x'); await tick(); expect(b.state).toBe('stuck'); vi.unstubAllGlobals()
  })
})
it('calls a dying plasma with the heaters off coasting, and a held one a gain', () => {
  const p = PRESETS[named('Honest try')].p, s = new Shot({ ...p, heat: 0 }), rec = { ...shoot(named('Honest try'), 1) }, r = { w: 0, t: 0, now: s.now, field: 5, slow: 1, ending: s.ending }
  expect(s.now.net).toBeGreaterThan(0); expect(netIs(rec, r)).toBe('coasting'); expect(heldQ(rec)).toBeNull()
  const d = shoot(named('The dream'), 2); expect(netIs(d, d.recs.at(-1)!)).toBe('gain'); expect(heldQ(d)).toBeGreaterThan(1)
})
