// The cloud half of full auto: npm run auto -- [seconds] [folder]
// Reads <folder>/now.json (last state, if there), runs experiments on every core, writes now.json, log.json and logId.txt.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { fresh, lists, merge, run, slower, type Batch, type Campaign } from '../src/research/campaign'
const [secs = '60', dir = 'auto-run'] = process.argv.slice(1).filter((a) => a !== '--'), at = Date.now()
const state = `${dir}/now.json`, WHERE = (['github', 'kaggle'].includes(process.env.AUTO_WHERE ?? '') ? process.env.AUTO_WHERE : 'cloud') as Batch['where'] // which cloud this is
if (process.env.AUTO_SEED) { // one core's share: same starting point, its own dice
  const c = JSON.parse(readFileSync(state, 'utf8')) as Campaign, end = Date.now() + +secs * 1000; let n = 0
  const b = run(c, +process.env.AUTO_SEED, Infinity, at, WHERE, () => (++n & 63) === 0 && Date.now() > end)
  writeFileSync(`${dir}/part-${process.env.AUTO_SEED}.json`, JSON.stringify({ cells: c.cells, b }))
} else {
  mkdirSync(dir, { recursive: true })
  let c: Campaign = fresh(at)
  if (existsSync(state)) { const old = JSON.parse(readFileSync(state, 'utf8')); c = { ...c, ...(old.data ?? old) } } // either the plain state or the whole database reply
  c.log = []; writeFileSync(state, JSON.stringify(c))
  const seed = Math.floor(at / 1000) * 16, cores = Math.min(8, availableParallelism())
  await Promise.all(Array.from({ length: cores }, (_, i) => new Promise<void>((ok, no) => { const p = spawn('npm', ['run', '-s', 'auto', '--', secs, dir], { env: { ...process.env, AUTO_SEED: String(seed + i) }, stdio: 'inherit' }); p.on('exit', (e) => (e ? no(new Error('a core stopped early')) : ok())) })))
  const parts = Array.from({ length: cores }, (_, i) => JSON.parse(readFileSync(`${dir}/part-${seed + i}.json`, 'utf8')) as { cells: Campaign['cells']; b: Batch })
  const sum = (k: 'fired' | 'checks' | 'passed') => parts.reduce((a, p) => a + p.b[k], 0), before = c.cells
  let out: Campaign = { ...c, fired: 0, checks: 0, passed: 0, batches: 0 }
  for (const p of parts) out = merge(out, { ...fresh(at), cells: p.cells })
  const changed = Object.entries(out.cells).filter(([k, t]) => t.ok && t.score !== before[k]?.score).sort((a, b) => b[1].score - a[1].score)
  const log: Batch = { n: c.batches + 1, at, seed, fired: sum('fired'), checks: sum('checks'), passed: sum('passed'), best: Math.max(...parts.map((p) => p.b.best)), where: WHERE, sample: parts.flatMap((p) => p.b.sample.slice(0, 8)),
    news: changed.slice(0, 10).map(([k, t]) => `${t.p.fuel}, ${(t.p.radius * 200).toPrecision(2)} cm wide: ${before[k]?.ok ? 'now works' : 'first net power,'} with heat leaking ${slower(t.leak)} slower than normal`) }
  const now: Campaign = { fired: c.fired + log.fired, checks: c.checks + log.checks, passed: c.passed + log.passed, batches: c.batches + 1, since: c.since || at, at, cells: out.cells, log: [] }
  writeFileSync(state, JSON.stringify(now)); writeFileSync(`${dir}/log.json`, JSON.stringify(log)); writeFileSync(`${dir}/logId.txt`, String(log.n).padStart(6, '0'))
  const L = lists(now), say = (n: string, l: typeof L.home) => console.log(`${n}: ${l.length} designs${l[0] ? `, best needs heat to leak ${slower(l[0].leak)} slower than normal` : ''}`)
  console.log(`Batch ${log.n}: ${log.fired} experiments, ${log.passed} made net power, ${changed.length} improved. ${now.fired} in all.`); say('House-size, ordinary leakage', L.home); say('House-size, hypothetical', L.hypo); say('Bigger', L.large)
}
