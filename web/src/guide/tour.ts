// The first-time guide: moves the view, rings the part being described, speaks, and waits for you where you have a job to do.
import steps from './script.json'
const clips = import.meta.glob('./voice/*.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
export type Wait = 'ready' | 'fired' | 'over'
export interface Hooks { view(v: string): void; ring(r: string): DOMRect | null; met(w: Wait): boolean; enter(id: string): void; duck(on: boolean): void; voice(): number }
type Step = { id: string; view: string; ring?: string; wait?: Wait; say: string }
const KEY = 'fusion-guide', $ = (id: string) => document.getElementById(id)!
export const seenGuide = () => { try { return !!localStorage.getItem(KEY) } catch { return false } }
export class Tour {
  at = -1; private audio = new Audio(); private spoken = false; private began = 0; private moveAt = 0
  constructor(private h: Hooks) {
    this.audio.addEventListener('ended', () => { this.spoken = true; this.h.duck(false); this.moveAt = performance.now() + 1100 }); this.audio.addEventListener('error', () => { this.spoken = false; this.h.duck(false) })
    $('tour-next').addEventListener('click', () => this.go(this.step.wait === 'fired' ? this.at + 3 : this.at + 1)); $('tour-back').addEventListener('click', () => this.go(this.at - 1)); $('tour-end').addEventListener('click', () => this.stop()); $('tour-say').addEventListener('click', () => this.speak())
    $('hello-go').addEventListener('click', () => { this.shut(); this.go(0) }); $('hello-no').addEventListener('click', () => this.shut())
  }
  get on() { return this.at >= 0 }
  hello() { ($('hello') as HTMLDialogElement).showModal() }
  private shut() { ($('hello') as HTMLDialogElement).close(); try { localStorage.setItem(KEY, '1') } catch { /* asks again next time */ } }
  private get step() { return steps[this.at] as Step }
  go(i: number) {
    if (i < 0) return; if (i >= steps.length) { this.stop(); return }
    this.at = i; this.began = performance.now(); this.moveAt = 0; const s = this.step; this.h.view(s.view); this.h.enter(s.id)
    $('tour').hidden = false; $('tour-text').textContent = s.say; $('tour-count').textContent = `${i + 1} of ${steps.length}`; ($('tour-back') as HTMLButtonElement).disabled = i === 0; $('tour-next').textContent = i === steps.length - 1 ? 'Finish' : s.wait ? 'Skip step' : 'Next'; this.speak()
  }
  private speak() { this.audio.pause(); this.spoken = false; this.moveAt = 0; const v = this.h.voice(); if (v <= 0) return; this.audio.src = clips[`./voice/${this.step.id}.mp3`]; this.audio.volume = v; this.h.duck(true); void this.audio.play().catch(() => this.h.duck(false)) } // captions carry on without sound
  stop() { this.at = -1; this.audio.pause(); this.h.duck(false); $('tour').hidden = $('ring').hidden = true }
  /** Called every frame. */
  frame() {
    if (!this.on) return
    const s = this.step, ring = $('ring'), b = s.ring ? this.h.ring(s.ring) : null, now = performance.now()
    ring.hidden = !b; if (b) { ring.style.transform = `translate(${b.x - 6}px,${b.y - 6}px)`; ring.style.width = b.width + 12 + 'px'; ring.style.height = b.height + 12 + 'px' }
    if (s.wait && now - this.began > 700 && this.h.met(s.wait) && (s.wait !== 'over' || this.spoken || this.audio.paused)) { this.go(this.at + 1); return }
    if (!s.wait && this.moveAt && now > this.moveAt && this.at < steps.length - 1) this.go(this.at + 1)
  }
}
