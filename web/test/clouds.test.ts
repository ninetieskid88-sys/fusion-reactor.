import { describe, expect, it } from 'vitest'
import { Auto } from '../src/research/auto'
import { CloudLink, readClouds, readRun } from '../src/research/clouds'
import saved from '../src/research/campaign.json'
const run = { id: '20261226-0000-github-collisions', date: '2026-12-26T00:00:00+00:00', where: 'github', size: 'full', title: 'T', evidence_level: 1, passed: true, ions: 5, tests: [{ id: 'P1', name: 'n', ok: true, result: 'r' }] }
const file = (updated: string, fired = 1000) => ({ v: 1, updated, clouds: { github: { at: updated, ok: true, note: '', campaign: { ...saved.now, fired }, log: [], runs: [run] } } })
const reply = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch
const auto = () => new Auto(() => {}, false)
describe('pull from all clouds', () => {
  it('adds what GitHub fired to the total, once', async () => {
    const a = auto(), before = a.fired, link = new CloudLink(a, () => {}, false, reply(file('2026-12-26T01:00:00Z')))
    await link.pull(); expect(link.said).toBe('New results loaded.'); await link.pull(); expect(link.said).toBe('You already have the latest.')
    expect(a.fired).toBe(before + 1000); expect(a.all.fired).toBe(before + 1000); expect(link.runs.some((r) => r.id === run.id)).toBe(true)
  })
  it('says plainly when there is nothing, an error, or no internet', async () => {
    const say = async (get: typeof fetch) => { const l = new CloudLink(auto(), () => {}, false, get); await l.pull(); expect(l.busy).toBe(false); return l.said }
    expect(await say(reply({}, 404))).toMatch(/no results saved/); expect(await say(reply({}, 500))).toMatch(/error 500/); expect(await say(reply({ v: 1 }))).toMatch(/could not read/)
    expect(await say((async () => { throw new Error('offline') }) as typeof fetch)).toMatch(/Could not reach/)
  })
  it('refuses damaged results', () => {
    expect(readClouds(null)).toBeNull(); expect(readClouds({ v: 1, updated: 'x', clouds: {} })).toBeNull(); expect(readRun({ ...run, where: 'mars' })).toBeNull()
    const d = readClouds({ v: 1, updated: '2026-12-26T01:00:00Z', clouds: { github: { campaign: { fired: 'lots' }, log: [{ n: 1 }], runs: [{ id: 3 }, run] } } })!
    expect(d.clouds.github!.campaign).toBeUndefined(); expect(d.clouds.github!.log).toEqual([]); expect(d.clouds.github!.runs.length).toBe(1)
  })
})
