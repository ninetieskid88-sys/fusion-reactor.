// The public address system. A computer-made British voice, played through a slightly boxy speaker in a large empty building.
import lines from './pa/lines.json'
import type { Sound } from './sound'
const files = import.meta.glob('./pa/*.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
export type Line = keyof typeof lines
export class Voice {
  volume = 1; quiet = () => false; said: string[] = []; private queue: Line[] = []; private bufs = new Map<Line, AudioBuffer>(); private src?: AudioBufferSourceNode; private until = 0; private idle = 0; private token = 0; private capt = document.getElementById('pa')!
  constructor(private sound: Sound) {}
  get busy() { return performance.now() < this.until }
  /** urgent: cut in over whatever is being said. */
  say(id: Line, urgent = false) {
    if (urgent) { this.stop(); this.queue = [] } else if (this.quiet()) return
    if (!this.queue.includes(id)) this.queue.push(id); if (this.queue.length > 2) this.queue.shift(); this.idle = 0
  }
  stop() { this.token++; try { this.src?.stop() } catch { /* already over */ } this.src = undefined; this.until = 0; this.capt.hidden = true; this.sound.under = 1 }
  step(dt: number, mood: boolean) {
    if (this.busy) return
    if (this.until) this.stop()
    const id = this.queue.shift(); if (id) { void this.play(id); return }
    if (mood && !this.quiet() && (this.idle += dt) > 150) { this.idle = -60 * Math.random(); const pick = (['idle1', 'idle2', 'idle3'] as const).find((k) => !this.said.includes(k)); if (pick) void this.play(pick) }
  }
  private async play(id: Line) {
    this.said.push(id); this.until = performance.now() + 1600 + lines[id].length * 62; this.capt.textContent = lines[id]; this.capt.hidden = false; const me = this.token, c = this.sound.ctx
    if (!c || this.volume <= 0 || this.sound.muted) return
    try {
      let b = this.bufs.get(id); if (!b) { const s = atob(files[`./pa/${id}.mp3`].split(',')[1]), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); b = await c.decodeAudioData(u.buffer); this.bufs.set(id, b) }
      if (me !== this.token) return
      this.until = performance.now() + b.duration * 1000 + 700; this.sound.under = 0.4; this.src = this.sound.speak(b, this.volume)
    } catch { /* the caption still shows */ }
  }
}
