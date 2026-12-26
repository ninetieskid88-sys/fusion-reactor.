// Everything you hear, made in code. tag: visual only (well, audible only). Loudness follows the live model, but real
// plasma is silent from the control room, and nothing here is a measurement.
const TAU = 0.12
type Loop = { g: GainNode; f?: BiquadFilterNode; o?: OscillatorNode[] }
export interface Scene { pumps: boolean; cryo: boolean; field: number; heaters: boolean; plasma: number; heat: number; robot: number; alarm: boolean; muted: boolean }
export class Sound {
  ctx?: AudioContext; private out!: GainNode; private noise!: AudioBuffer; private loops: Record<string, Loop> = {}; private beepAt = 0; private last = 0
  volume = 0.7; duck = 1; muted = false
  /** Browsers only allow sound after a tap or key, so this is called from the first one. */
  wake() {
    const n = navigator as unknown as { audioSession?: { type: string } }; try { if (n.audioSession) n.audioSession.type = 'playback' } catch { /* older iPhones follow the silent switch */ }
    if (this.ctx) { if (this.ctx.state !== 'running') void this.ctx.resume(); return }
    try {
      const c = (this.ctx = new AudioContext()); this.out = c.createGain(); this.out.gain.value = 0; const lim = c.createDynamicsCompressor(); this.out.connect(lim).connect(c.destination)
      const b = (this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate)), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = 0.97 * l + 0.03 * (Math.random() * 2 - 1); d[i] = l * 6 } // brown-ish noise
      for (let i = 0; i < 2000; i++) { const k = i / 2000; d[i] = d[i] * k + d[d.length - 2000 + i] * (1 - k) } // no click where it loops
      const hiss = (type: BiquadFilterType, hz: number, q = 0.7, rate = 1): Loop => { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; s.loopEnd = 3 - 2000 / c.sampleRate; f.type = type; f.frequency.value = hz; f.Q.value = q; g.gain.value = 0; s.connect(f).connect(g).connect(this.out); s.start(); return { g, f } }
      const hum = (hz: number[], type: OscillatorType = 'sine'): Loop => { const g = c.createGain(); g.gain.value = 0; const o = hz.map((h, i) => { const q = c.createOscillator(), a = c.createGain(); q.type = type; q.frequency.value = h; a.gain.value = 1 / (i + 1); q.connect(a).connect(g); q.start(); return q }); g.connect(this.out); return { g, o } }
      this.loops = { air: hiss('lowpass', 320), vent: hiss('bandpass', 850, 0.6), // phone speakers cannot play the deep layers, so each has a higher one
        whine: hum([620, 1243]),  pumps: hum([49, 98.6, 147.4]), pumpAir: hiss('bandpass', 700, 1.2), cryo: hiss('highpass', 3800, 0.5, 1.8), bank: hum([100, 200, 300, 400]), heaters: hum([120, 240.7], 'sawtooth'), roar: hiss('lowpass', 200, 0.9), edge: hiss('bandpass', 1400, 1.6, 1.3), motor: hum([180, 361], 'triangle') }
    } catch { this.ctx = undefined }
  }
  private set(n: string, v: number, hz?: number, pitch?: number) { const l = this.loops[n], t = this.ctx!.currentTime; l.g.gain.setTargetAtTime(v, t, TAU); if (hz) l.f!.frequency.setTargetAtTime(hz, t, TAU); if (pitch) l.o!.forEach((o, i) => o.frequency.setTargetAtTime(pitch * (i + 1), t, TAU)) }
  step(t: number, s: Scene) {
    if (!this.ctx || t - this.last < 0.08) return; this.last = t; this.muted = s.muted
    this.out.gain.setTargetAtTime(s.muted || document.hidden ? 0 : this.volume * this.duck, this.ctx.currentTime, 0.1)
    this.set('air', 0.09); this.set('vent', 0.16); this.set('whine', s.field > 0.1 ? 0.007 : 0, undefined, 480 + s.field * 22); this.set('pumps', s.pumps ? 0.05 : 0); this.set('pumpAir', s.pumps ? 0.13 : 0); this.set('cryo', s.cryo ? 0.05 * (0.6 + 0.4 * Math.sin(t * 2.4)) : 0)
    this.set('bank', Math.min(0.05, s.field * 0.004), undefined, 100 + s.field * 1.5); this.set('heaters', s.plasma > 0.05 && s.heaters ? 0.012 : 0)
    this.set('roar', 0.34 * s.plasma, 120 + 520 * s.heat); this.set('edge', 0.4 * s.plasma * (0.75 + 0.25 * Math.sin(t * 7.1) * Math.sin(t * 2.7)), 900 + 1500 * s.heat); this.set('motor', Math.min(0.03, s.robot * 0.05), undefined, 150 + s.robot * 160)
    if (s.alarm && t > this.beepAt) { this.beepAt = t + 1.6; this.tone(880, 0.16, 0.09, 'square'); this.tone(660, 0.2, 0.08, 'square', 0.2) }
  }
  private tone(hz: number, len: number, v: number, type: OscillatorType = 'sine', at = 0, to = hz) { const c = this.ctx; if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.type = type; o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(Math.max(to, 1), t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, t + len); o.connect(g).connect(this.out); o.start(t); o.stop(t + len + 0.02) }
  private burst(hz: number, len: number, v: number, to = hz, type: BiquadFilterType = 'bandpass', at = 0) { const c = this.ctx; if (!c) return; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at; s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(hz, t); f.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 2); s.stop(t + len) }
  click() { this.burst(2600, 0.03, 0.5); this.tone(190, 0.04, 0.1, 'triangle') }
  tick() { this.burst(4200, 0.012, 0.35) }
  clack() { this.burst(1500, 0.05, 0.9); this.tone(120, 0.09, 0.22, 'triangle', 0, 70) }
  camera() { this.burst(5000, 0.09, 0.25, 1200) }
  gas() { this.burst(5200, 0.7, 0.3, 2200, 'highpass') }
  fire() { this.tone(95, 0.9, 0.8, 'sine', 0, 26); this.burst(1800, 0.5, 1.4, 120, 'lowpass'); this.tone(900, 0.4, 0.14, 'sawtooth', 0, 90); this.burst(1200, 0.8, 0.9, 500) }
  over(how: string) {
    if (how === 'beta') { this.tone(120, 0.7, 0.9, 'sine', 0, 24); this.burst(3000, 0.9, 1.6, 90, 'lowpass') } // pressure bursts the field
    else if (how === 'scram') { this.tone(240, 1.6, 0.2, 'triangle', 0, 40); this.clack() }
    else { this.burst(2400, 1.6, 0.7, 140, 'lowpass'); this.tone(170, 1.3, 0.25, 'sine', 0, 38) } // heat leaks away
  }
  win(big: boolean) {
    const c = this.ctx; if (!c) return
    ;[523.25, 659.25, 783.99, 1046.5].slice(0, big ? 4 : 3).forEach((f, i) => this.tone(f, 2.2, 0.14, 'triangle', i * 0.16)); if (!big) return
    const len = 5, buf = c.createBuffer(1, c.sampleRate * len, c.sampleRate), d = buf.getChannelData(0) // a small crowd clapping: hundreds of short bursts
    for (let k = 0; k < 900; k++) { const at = Math.random() ** 0.8 * len, n = Math.floor(at * c.sampleRate), l = Math.floor(c.sampleRate * 0.012), v = 0.35 * Math.min(1, at * 2) * Math.min(1, (len - at) / 2.5); for (let i = 0; i < l && n + i < d.length; i++) d[n + i] += (Math.random() * 2 - 1) * v * Math.exp(-i / (l / 4)) }
    const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = buf; b.type = 'bandpass'; b.frequency.value = 1500; b.Q.value = 0.6; g.gain.value = 0.3; s.connect(b).connect(g).connect(this.out); s.start(c.currentTime + 0.5)
  }
}
