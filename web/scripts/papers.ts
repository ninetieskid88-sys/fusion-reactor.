// Refreshes the bundled paper list used when the page cannot reach the catalogue: npm run papers
import { writeFileSync } from 'node:fs'
import { fetchPapers } from '../src/research/feed'
const l = await fetchPapers(); writeFileSync(new URL('../src/research/papers.json', import.meta.url), JSON.stringify({ papers: l.papers, fetched: l.fetched }, null, 1)); console.log(l.papers.length, 'papers'); for (const p of l.papers) if (p.seconds) console.log(p.topic, p.seconds, p.title.slice(0, 70), '|', p.quote.slice(0, 200))
