// Graphics settings. Presets plus every dial on its own, remembered in this browser. None of them change the physics,
// except "ions", which sets how many test ions are followed (the counter on the ion tablet always says how many).
export interface Gfx { sharp: number; feed: number; steps: number; msaa: number; bloom: boolean; metal: boolean; lights: boolean; ions: number; thumbs: number; fps: number; auto: boolean; phone: boolean; vol: number; voice: number; mood: boolean; suit: boolean }
export const PRESET: Record<string, Omit<Gfx, 'phone' | 'auto' | 'vol' | 'voice' | 'mood' | 'suit'>> = {
  Smoothest: { sharp: 1, feed: 400, steps: 16, msaa: 0, bloom: false, metal: false, lights: false, ions: 4000, thumbs: 0, fps: 30 },
  Phone: { sharp: 1.5, feed: 600, steps: 24, msaa: 2, bloom: true, metal: false, lights: false, ions: 8000, thumbs: 1.5, fps: 30 },
  Balanced: { sharp: 1.5, feed: 840, steps: 44, msaa: 4, bloom: true, metal: false, lights: true, ions: 20000, thumbs: 0.3, fps: 60 },
  Full: { sharp: 2, feed: 1120, steps: 80, msaa: 4, bloom: true, metal: true, lights: true, ions: 20000, thumbs: 0.05, fps: 60 },
}
const coarse = matchMedia('(pointer: coarse)').matches, small = Math.min(screen.width, screen.height) <= 600
export const suggested = () => (coarse && small ? 'Phone' : coarse ? 'Balanced' : 'Full')
const KEY = 'fusion-graphics'
export function loadGfx(preset?: string | null, phone?: boolean): Gfx {
  const base = { ...PRESET[preset && PRESET[preset] ? preset : suggested()], auto: true, phone: phone ?? (coarse && small), vol: 70, voice: 100, mood: true, suit: true }
  if (preset) return base
  try { return { ...base, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return base }
}
export function saveGfx(g: Gfx) { try { localStorage.setItem(KEY, JSON.stringify(g)) } catch { /* private window: lasts for this visit */ } }
export const nameOf = (g: Gfx) => Object.keys(PRESET).find((k) => (Object.keys(PRESET[k]) as (keyof typeof PRESET.Full)[]).every((f) => PRESET[k][f] === g[f])) ?? 'Custom'

type Row = { k: keyof Gfx; name: string; min?: number; max?: number; step?: number; show?: (v: number) => string }
const pc = (v: number) => (v ? v + '%' : 'off'), ROWS: Row[] = [
  { k: 'vol', name: 'Room sounds', min: 0, max: 100, step: 5, show: pc }, { k: 'voice', name: 'Voices', min: 0, max: 100, step: 5, show: pc },
  { k: 'sharp', name: 'Room sharpness', min: 0.75, max: 2, step: 0.25, show: (v) => v + 'x' }, { k: 'feed', name: 'Reactor picture', min: 320, max: 1280, step: 40, show: (v) => v + ' px' },
  { k: 'steps', name: 'Plasma detail', min: 12, max: 96, step: 4, show: String }, { k: 'ions', name: 'Ions followed', min: 2000, max: 20000, step: 2000, show: (v) => v.toLocaleString('en') },
  { k: 'thumbs', name: 'Small monitors', min: 0, max: 3, step: 0.05, show: (v) => (v ? `every ${v < 0.1 ? 'moment' : +v.toFixed(2) + ' s'}` : 'frozen') }, { k: 'msaa', name: 'Edge smoothing', min: 0, max: 4, step: 2, show: (v) => (v ? v + 'x' : 'off') },
  { k: 'fps', name: 'Frame limit', min: 20, max: 60, step: 10, show: (v) => v + ' a second' },
  { k: 'mood', name: 'Eerie extras (flicker, odd noises)' }, { k: 'suit', name: 'Space suit when it gets hot' }, { k: 'metal', name: 'Full metal detail' }, { k: 'bloom', name: 'Soft glow' }, { k: 'lights', name: 'Extra room lights' }, { k: 'auto', name: 'Lower quality by itself if slow' }, { k: 'phone', name: 'Buttons around the screen' } ]
/** The settings sheet: plain HTML so it is always readable. */
export function settingsSheet(g: Gfx, changed: (k: keyof Gfx | 'preset') => void) {
  const el = document.getElementById('gfx') as HTMLDialogElement, body = el.querySelector('.rows')!, pre = el.querySelector('.presets')!
  const paint = () => {
    const now = nameOf(g); pre.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.p === now)))
    for (const r of ROWS) { const i = document.getElementById('g-' + r.k) as HTMLInputElement; if (r.show) { i.value = String(g[r.k]); i.parentElement!.querySelector('output')!.textContent = r.show(g[r.k] as number) } else i.checked = g[r.k] as boolean }
  }
  pre.innerHTML = Object.keys(PRESET).map((p) => `<button data-p="${p}">${p}</button>`).join('')
  body.innerHTML = ROWS.map((r) => r.show ? `<label><span>${r.name}</span><input id="g-${r.k}" type="range" min="${r.min}" max="${r.max}" step="${r.step}"><output></output></label>` : `<label class="tick"><span>${r.name}</span><input id="g-${r.k}" type="checkbox"></label>`).join('')
  const done = (k: keyof Gfx | 'preset') => { saveGfx(g); paint(); changed(k) }
  pre.addEventListener('click', (e) => { const p = (e.target as HTMLElement).dataset.p; if (p) { Object.assign(g, PRESET[p]); done('preset') } })
  for (const r of ROWS) document.getElementById('g-' + r.k)!.addEventListener(r.show ? 'change' : 'input', (e) => { const i = e.target as HTMLInputElement; (g as unknown as Record<string, unknown>)[r.k] = r.show ? +i.value : i.checked; done(r.k) })
  el.addEventListener('click', (e) => { if (e.target === el || (e.target as HTMLElement).dataset.close !== undefined) el.close() })
  el.addEventListener('input', (e) => { const i = e.target as HTMLInputElement, r = ROWS.find((q) => 'g-' + q.k === i.id); if (r?.show) i.parentElement!.querySelector('output')!.textContent = r.show(+i.value) })
  const full = el.querySelector<HTMLButtonElement>('.full')!; full.hidden = !document.fullscreenEnabled
  full.addEventListener('click', () => { void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape')).catch(() => {}); el.close() })
  paint(); return { open: () => { paint(); el.showModal() }, fps: (s: string) => { if (el.open) el.querySelector('.fps')!.textContent = s } }
}
