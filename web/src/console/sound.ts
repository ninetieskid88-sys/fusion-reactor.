// Everything you hear except the voice, made in code. For show only: loudness and pitch follow the live machine, but real
// plasma cannot be heard, and nothing here is a measurement.
type Loop = { g: GainNode; f?: BiquadFilterNode; o?: OscillatorNode[] }
export type Where = 'desk' | 'window' | 'robot'
export interface Scene { pumps: number; cryo: boolean; charge: number; field: number; heaters: boolean; plasma: number; heat: number; robot: number; alarm: boolean; siren: number; danger: number; suit: boolean; leak: number; muted: boolean; where: Where; mood: boolean }
export class Sound {
  ctx?: AudioContext; private out!: GainNode; private hall!: BiquadFilterNode; private hallGain!: GainNode; private wet!: GainNode; private noise!: AudioBuffer; private loops: Record<string, Loop> = {}; private beepAt = 0; private hornAt = 0; private oddAt = 0; private groanAt = 0; private beatAt = 0; private puffAt = 0; private hush = 0; private last = 0
  volume = 0.7; duck = 1; under = 1; muted = false
  /** Browsers only allow sound after a tap or key, so this is called from the first one. */
  wake() {
    const n = navigator as unknown as { audioSession?: { type: string } }; try { if (n.audioSession) n.audioSession.type = 'playback' } catch { /* older iPhones follow the silent switch */ }
    if (this.ctx) { if (this.ctx.state !== 'running') void this.ctx.resume(); return }
    try {
      const c = (this.ctx = new AudioContext()), sr = c.sampleRate; this.out = c.createGain(); this.out.gain.value = 0; const lim = c.createDynamicsCompressor(); this.out.connect(lim).connect(c.destination)
      // a big concrete building: a long dark echo
      const imp = c.createBuffer(2, sr * 2.6, sr); for (let ch = 0; ch < 2; ch++) { const d = imp.getChannelData(ch); let l = 0; for (let i = 0; i < d.length; i++) { const k = i / d.length; l += (0.55 - 0.45 * k) * (Math.random() * 2 - 1 - l); d[i] = l * (1 - k) ** 2 * Math.exp(-3 * k) * (i < sr * 0.012 ? 0 : 1) } }
      const rev = c.createConvolver(); rev.buffer = imp; this.wet = c.createGain(); this.wet.gain.value = 0.9; this.wet.connect(rev).connect(this.out)
      // machine noise reaches you through the wall, the glass, or a microphone on the vessel
      this.hall = c.createBiquadFilter(); this.hall.type = 'lowpass'; this.hall.frequency.value = 1200; this.hallGain = c.createGain(); this.hall.connect(this.hallGain).connect(this.out)
      const b = (this.noise = c.createBuffer(1, sr * 3, sr)), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = 0.97 * l + 0.03 * (Math.random() * 2 - 1); d[i] = l * 6 }
      for (let i = 0; i < 2000; i++) { const k = i / 2000; d[i] = d[i] * k + d[d.length - 2000 + i] * (1 - k) } // no click where it loops
      const hiss = (type: BiquadFilterType, hz: number, q = 0.7, rate = 1, to: AudioNode = this.hall): Loop => { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; s.loopEnd = 3 - 2000 / sr; f.type = type; f.frequency.value = hz; f.Q.value = q; g.gain.value = 0; s.connect(f).connect(g).connect(to); s.start(); return { g, f } }
      const hum = (hz: number[], type: OscillatorType = 'sine', to: AudioNode = this.hall): Loop => { const g = c.createGain(); g.gain.value = 0; const o = hz.map((h, i) => { const q = c.createOscillator(), a = c.createGain(); q.type = type; q.frequency.value = h; a.gain.value = 1 / (i + 1); q.connect(a).connect(g); q.start(); return q }); g.connect(to); return { g, o } }
      // each deep layer has a higher partner, because phone speakers cannot play the deep one
      this.loops = { air: hiss('lowpass', 320, 0.7, 1, this.out), vent: hiss('bandpass', 850, 0.6, 1, this.out), rumble: hiss('lowpass', 95, 1.2, 0.6), grind: hiss('bandpass', 520, 2.2, 0.7), pumps: hum([49, 98.6, 147.4]), pumpAir: hiss('bandpass', 700, 1.2), turbo: hum([220, 440, 660], 'triangle'), cryo: hiss('highpass', 3800, 0.5, 1.8),
        wheel: hum([40, 80, 120, 160, 200, 240, 280, 320], 'sawtooth'), bank: hum([100, 200, 300, 400]), whine: hum([620, 1243]), heaters: hum([120, 240.7], 'sawtooth'), roar: hiss('lowpass', 200, 0.9), edge: hiss('bandpass', 1400, 1.6, 1.3), motor: hum([180, 361], 'triangle', this.out),
        strain: hum([38, 76.9, 114.2, 153.5, 229], 'sawtooth'), scream: hum([700, 741, 1057], 'sawtooth', this.wet), shudder: hiss('bandpass', 380, 1.6, 0.8, this.out),
        leak: hiss('bandpass', 2600, 0.9, 1.6, this.out), dread: hum([55, 58.3, 82.4, 164.8], 'sine', this.out), choir: hum([329.6, 349.2, 493.9], 'sine', this.wet) }
    } catch { this.ctx = undefined }
  }
  private set(n: string, v: number, hz?: number, pitch?: number) { const l = this.loops[n], t = this.ctx!.currentTime; l.g.gain.setTargetAtTime(v, t, 0.12); if (hz) l.f!.frequency.setTargetAtTime(hz, t, 0.12); if (pitch) l.o!.forEach((o, i) => o.frequency.setTargetAtTime(pitch * (i + 1), t, 0.12)) }
  step(t: number, s: Scene) {
    if (!this.ctx || t - this.last < 0.08) return; this.last = t; this.muted = s.muted; const now = this.ctx.currentTime, slow = (a: number, b = 0) => 0.5 + 0.5 * Math.sin(t * a + b)
    this.out.gain.setTargetAtTime(s.muted || document.hidden ? 0 : this.volume, now, 0.1); const d = this.duck * this.under
    this.hall.frequency.setTargetAtTime({ desk: 1200, window: 2600, robot: 14000 }[s.where], now, 0.25); this.hallGain.gain.setTargetAtTime(d * { desk: 0.9, window: 1.35, robot: 1.7 }[s.where], now, 0.25)
    this.set('air', 0.09 * d); this.set('vent', 0.13 * d); const alive = Math.max(s.pumps, s.charge * 0.6)
    this.set('rumble', 0.55 * alive); this.set('grind', 0.16 * alive * (0.7 + 0.3 * slow(1.9)))
    this.set('pumps', 0.055 * s.pumps, undefined, 28 + 21 * s.pumps); this.set('pumpAir', 0.13 * s.pumps, 300 + 420 * s.pumps); this.set('turbo', 0.013 * s.pumps, undefined, 60 + 420 * s.pumps ** 1.5)
    this.set('cryo', s.cryo ? 0.07 * (0.4 + 0.6 * slow(2.4) ** 3) : 0); this.set('wheel', s.charge > 0.01 ? 0.016 + 0.03 * s.charge : 0, undefined, 24 + 62 * s.charge)
    this.set('bank', Math.min(0.05, s.field * 0.004), undefined, 100 + s.field * 1.5); this.set('whine', s.field > 0.1 ? 0.008 : 0, undefined, 480 + s.field * 22); this.set('heaters', s.plasma > 0.05 && s.heaters ? 0.014 : 0)
    this.set('roar', 0.6 * s.plasma, 120 + 520 * s.heat); this.set('edge', 0.42 * s.plasma * (0.75 + 0.25 * Math.sin(t * 7.1) * Math.sin(t * 2.7)), 900 + 1500 * s.heat); this.set('motor', d * Math.min(0.04, s.robot * 0.06), undefined, 150 + s.robot * 160)
    this.set('leak', d * 0.5 * s.leak * (0.85 + 0.15 * slow(3.1)), 2200 + 900 * slow(0.8))
    this.set('dread', s.mood ? d * 0.085 * (0.35 + 0.65 * slow(0.11)) : 0); this.set('choir', s.mood ? d * 0.02 * slow(0.07, 2) * slow(0.19) : 0)
    // pushed too hard: a growl that climbs, steel groaning faster and faster, a heartbeat, then a thin scream
    const k = s.siren ? 0 : s.danger; this.set('strain', k > 0.02 ? 0.02 + 0.1 * k : 0, undefined, 30 + 58 * k * k); this.set('shudder', 0.75 * k * k * (0.55 + 0.45 * Math.sin(t * (9 + 16 * k))), 260 + 500 * k); this.set('scream', k > 0.5 ? 0.11 * ((k - 0.5) / 0.5) ** 2 : 0, undefined, 420 + 900 * Math.max(0, k - 0.5))
    if (k > 0.03 && t > this.groanAt) { this.groanAt = t + (0.5 + 5.5 * (1 - k) ** 1.6) * (0.7 + 0.6 * Math.random()); this.groan(k) }
    if (k > 0.4 && t > this.beatAt) { this.beatAt = t + 1.05 - 0.55 * k; const v = 0.5 * k; this.tone(74, 0.16, v, 'sine', 0, 46); this.tone(150, 0.08, v * 0.5, 'triangle', 0, 80); this.tone(66, 0.18, v * 0.7, 'sine', 0.17, 42) }
    if (t < this.hush) this.out.gain.setTargetAtTime(0, now, 0.03)
    if (s.siren) { if (t > this.hornAt) { this.hornAt = t + 1.75; this.whoop(262, 660, 2.1, 0.36 * s.siren) } } else { this.hornAt = 0; const w = k > 0.4 ? (k - 0.4) / 0.6 : 0; if ((s.alarm || w) && t > this.beepAt) { this.beepAt = t + (w ? 3 - 1.3 * w : 4.5); this.whoop(220, w ? 370 + 220 * w : 330, w ? 2.2 - 0.3 * w : 2.6, w ? 0.24 + 0.32 * w : 0.17) } } // the same siren, lower and lazier, when it is only a caution
    if (s.suit && t > this.puffAt) { const gap = 4.4 - 2.2 * s.danger; this.puffAt = t + gap; this.burst(900, gap * 0.36, 0.2, 1500, 'bandpass'); this.burst(1100, gap * 0.42, 0.26, 420, 'bandpass', gap * 0.46); this.tone(2100, 0.03, 0.02, 'sine', gap * 0.42) } // your own breath in the helmet
    if (s.mood && !s.siren && t > this.oddAt) { if (this.oddAt) this.odd(); this.oddAt = t + 6 + Math.random() * 14 }
  }
  /** Something, somewhere in the building. */
  private odd() {
    const k = Math.floor(Math.random() * 9), v = 0.6 + Math.random() * 0.5
    if (k === 0) { const f = 62 + Math.random() * 25; for (const m of [1, 2.02, 5.1]) this.tone(f * m, 3.2, (0.12 * v) / m, 'sawtooth', 0, f * m * 0.72, 1, 420) } // steel under strain
    else if (k === 1) this.clang(300 + Math.random() * 260, 0.09 * v)
    else if (k === 2) for (let i = 0; i < 3; i++) this.clang(190, 0.07 * v, i * 0.42 + Math.random() * 0.05) // three knocks
    else if (k === 3) { this.burst(1700, 0.22, 0.12 * v, 1700, 'bandpass'); this.burst(2300, 0.5, 0.08 * v, 1200, 'bandpass', 0.3); this.tone(1240, 0.09, 0.02 * v, 'square', 0.85) } // a radio nobody is holding
    else if (k === 4) this.burst(260, 4, 0.5 * v, 900, 'bandpass', 0, 1) // air moving through a duct
    else if (k === 5) for (let i = 0; i < 7; i++) { this.burst(420, 0.09, (0.1 + 0.05 * i) * v, 180, 'bandpass', i * 0.62, 1); this.tone(96, 0.12, 0.05 * v, 'sine', i * 0.62, 60, 1) } // footsteps, getting closer. Then they stop
    else if (k === 6) { this.burst(240, 1.6, 0.35 * v, 420, 'bandpass', 0, 1); this.tone(61, 1.4, 0.4 * v, 'triangle', 1.6, 30, 1); this.clang(118, 0.09 * v, 1.62) } // a heavy door, somewhere below
    else if (k === 7) for (let i = 0; i < 2; i++) { this.burst(700, 1.5, 0.14 * v, 420, 'bandpass', i * 2.7, 0.7); this.burst(420, 1.3, 0.12 * v, 800, 'bandpass', 1.4 + i * 2.7, 0.7) } // breathing, or the air plant
    else [392, 370, 311.1].forEach((f, i) => this.tone(f, 2.6, 0.03 * v, 'sine', i * 1.1, f * 0.97, 1.6)) // three notes of nothing in particular
  }
  private clang(f: number, v: number, at = 0) { for (const [m, l] of [[1, 2.2], [2.76, 1.5], [5.4, 0.8], [8.9, 0.4]]) this.tone(f * m, l, v / m ** 0.6, 'sine', at, f * m, 1); this.burst(1400, 0.05, v * 4, 1400, 'bandpass', at, 1) }
  /** Steel under more load than it likes: deep, with a rasp on top so a phone can play it. */
  groan(k: number) {
    const f = (70 + Math.random() * 40) * (1 + 0.5 * k), len = 1.1 + Math.random() * 1.6, up = Math.random() < k ? 1.3 : 0.74, v = 0.1 + 0.2 * k
    for (const [m, a] of [[1, 1], [2.03, 0.8], [3.1, 0.55], [6.2, 0.4]]) this.tone(f * m, len, v * a, 'sawtooth', 0, f * m * up, 0.9, 500 + 1500 * k, 0.12)
    if (Math.random() < 0.3 + k) this.clang(170 + Math.random() * 380, 0.05 + 0.12 * k, Math.random() * 0.8) // a bolt letting go
  }
  /** One crack running through thick glass. */
  crack(v = 1) { this.burst(4200, 0.05, 1.6 * v, 2500, 'bandpass', 0, 0.7); for (let i = 0; i < 5; i++) { const f = 2600 + Math.random() * 3800; this.tone(f, 0.18, 0.07 * v, 'sine', 0.02 + i * 0.05 * Math.random(), f, 0.6) } }
  /** Everything stops, just before the end. */
  silence(t: number) { this.hush = t + 0.5; this.last = 0 }
  /** One whoop of the classic siren, with the edges taken off: a slow rise, a hang, then a fall, in a warm round tone with a lot of room around it. */
  private whoop(lo: number, hi: number, len: number, v: number, at = 0) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + at, N = 64, curve = (f: (x: number) => number) => Float32Array.from({ length: N }, (_, i) => f(i / (N - 1)))
    const bend = (x: number) => (x < 0.62 ? Math.sin((x / 0.62) * Math.PI / 2) ** 1.3 : 1 - 0.55 * ((x - 0.62) / 0.38) ** 1.6), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.Q.value = 0.4
    f.frequency.setValueCurveAtTime(curve((x) => 700 + 1500 * bend(x)), t, len); g.gain.setValueCurveAtTime(curve((x) => v * Math.max(0.6, this.under) * Math.min(1, x / 0.16) * Math.min(1, (1 - x) / 0.3) ** 1.4), t, len)
    for (const [m, a, type] of [[1, 0.5, 'triangle'], [1.004, 0.3, 'sawtooth'], [0.996, 0.3, 'sawtooth'], [1.5, 0.22, 'triangle'], [2, 0.16, 'sine'], [0.5, 0.3, 'triangle']] as [number, number, OscillatorType][]) { const o = c.createOscillator(), q = c.createGain(); q.gain.value = a; o.type = type; o.frequency.setValueCurveAtTime(curve((x) => (lo + (hi - lo) * bend(x)) * m), t, len); o.connect(q).connect(f); o.start(t); o.stop(t + len + 0.02) }
    f.connect(g).connect(this.out); this.send(g, 0.7)
  }
  /** Auto found something better: two soft rising notes. */
  found() { this.tone(880, 0.7, 0.05, 'sine', 0, 880, 0.4); this.tone(1318.5, 0.9, 0.05, 'sine', 0.16, 1318.5, 0.5) }
  private tone(hz: number, len: number, v: number, type: OscillatorType = 'sine', at = 0, to = hz, wet = 0, lp = 0, rise = 0.006) { const c = this.ctx; if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.type = type; o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(Math.max(to, 1), t + len); g.gain.setValueAtTime(0, t); v *= this.under; g.gain.linearRampToValueAtTime(v, t + rise); g.gain.exponentialRampToValueAtTime(0.0005, t + len); let n: AudioNode = o; if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); n = f } n.connect(g); g.connect(this.out); if (wet) this.send(g, wet); o.start(t); o.stop(t + len + 0.02) }
  private send(n: AudioNode, v: number) { const s = this.ctx!.createGain(); s.gain.value = v; n.connect(s).connect(this.wet) }
  private burst(hz: number, len: number, v: number, to = hz, type: BiquadFilterType = 'bandpass', at = 0, wet = 0) { const c = this.ctx; if (!c) return; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at; s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.setValueAtTime(hz, t); f.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len); s.connect(f).connect(g).connect(this.out); if (wet) this.send(g, wet); s.start(t, Math.random() * 2); s.stop(t + len) }
  /** Play a recorded announcement through the building's speakers. */
  speak(b: AudioBuffer, v: number) { const c = this.ctx!, s = c.createBufferSource(), hp = c.createBiquadFilter(), mid = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; hp.type = 'highpass'; hp.frequency.value = 170; mid.type = 'peaking'; mid.frequency.value = 1500; mid.gain.value = 3; g.gain.value = 1.5 * v; s.connect(hp).connect(mid).connect(g).connect(this.out); this.send(g, 0.22); s.start(); return s }
  sip() { this.burst(900, 0.55, 0.5, 2600); this.burst(3200, 0.4, 0.25, 4200, 'highpass', 0.1); this.tone(210, 0.16, 0.3, 'sine', 0.72, 85); this.tone(160, 0.14, 0.2, 'sine', 0.95, 70); this.burst(420, 0.9, 0.3, 260, 'bandpass', 1.15, 0.2) } // slurp, swallow, and a satisfied breath
  mug() { this.burst(1100, 0.05, 0.7); this.tone(720, 0.12, 0.09, 'triangle', 0, 640) }
  /** Somebody walking up with the pot. */
  steps() { for (let i = 0; i < 6; i++) { this.burst(420, 0.09, 0.12 + 0.06 * i, 180, 'bandpass', 1.1 + i * 0.62, 0.7); this.tone(96, 0.12, 0.05 + 0.02 * i, 'sine', 1.1 + i * 0.62, 60, 0.6) } }
  pour() { this.burst(620, 2.8, 0.5, 1900, 'bandpass', 0.1); this.burst(2800, 2.7, 0.16, 4200, 'bandpass', 0.15); for (let i = 0; i < 14; i++) this.tone(300 + i * 26 + Math.random() * 80, 0.07, 0.05, 'sine', 0.2 + i * 0.18, 520 + i * 40) }
  click() { this.burst(2600, 0.03, 0.5); this.tone(190, 0.04, 0.1, 'triangle') }
  tick() { this.burst(4200, 0.012, 0.35) }
  clack() { this.burst(1500, 0.05, 0.9); this.tone(120, 0.09, 0.22, 'triangle', 0, 70) }
  camera() { this.burst(5000, 0.09, 0.25, 1200) }
  gas() { this.burst(5200, 0.9, 0.3, 2200, 'highpass', 0, 0.4) }
  /** A big contactor closing somewhere behind the wall. */
  relay() { this.burst(900, 0.09, 1.1, 300, 'lowpass', 0, 0.8); this.tone(82, 0.3, 0.4, 'sine', 0, 45, 0.6); this.clang(210, 0.03, 0.02) }
  fire() { this.tone(88, 1.5, 1.1, 'sine', 0, 22, 0.5); this.tone(180, 0.5, 0.5, 'triangle', 0, 48, 0.7); this.burst(2200, 0.7, 1.9, 110, 'lowpass', 0, 0.8); this.tone(900, 0.4, 0.12, 'sawtooth', 0, 90, 0.4); this.burst(1200, 0.9, 1, 420, 'bandpass', 0.02, 0.7); this.clang(150, 0.09, 0.05) }
  over(how: string) {
    if (how === 'beta') { this.tone(120, 1.2, 1.1, 'sine', 0, 22, 0.6); this.burst(3000, 1.2, 2, 90, 'lowpass', 0, 0.9); this.clang(130, 0.12, 0.04) } // pressure bursts the field
    else if (how === 'scram') { this.tone(240, 2.2, 0.22, 'triangle', 0, 36, 0.4); this.relay() }
    else { this.burst(2400, 1.8, 0.8, 140, 'lowpass', 0, 0.4); this.tone(170, 1.5, 0.28, 'sine', 0, 34, 0.4) } // heat leaks away
  }
  /** Thick glass failing: one crack, then a long fall of pieces. */
  shatter() { this.burst(3400, 0.16, 2.2, 1500, 'bandpass', 0, 0.8); for (let i = 0; i < 46; i++) { const at = 0.03 + Math.random() ** 1.8 * 2.2, f = 2100 + Math.random() * 5200; this.tone(f, 0.12 + Math.random() * 0.25, 0.05 * (1 - at / 3), 'sine', at, f, 0.5); if (i % 3 === 0) this.burst(5200, 0.05, 0.6 * (1 - at / 3), 5200, 'bandpass', at, 0.4) } this.burst(900, 7, 1.2, 500, 'bandpass', 0.1, 0.3) }
  /** The magnet lets go: a deep crack, then gas roaring out. */
  quench() { this.over('beta'); this.tone(55, 2.6, 1, 'sine', 0.05, 20, 0.5); this.burst(3200, 6, 1.1, 1500, 'bandpass', 0.25, 0.5); this.burst(700, 7, 0.9, 300, 'lowpass', 0.2, 0.5) }
  win(big: boolean) {
    const c = this.ctx; if (!c) return
    ;[523.25, 659.25, 783.99, 1046.5].slice(0, big ? 4 : 3).forEach((f, i) => this.tone(f, 2.2, 0.14, 'triangle', i * 0.16, f, 0.3)); if (!big) return
    const len = 5, buf = c.createBuffer(1, c.sampleRate * len, c.sampleRate), d = buf.getChannelData(0) // a small crowd clapping: hundreds of short bursts
    for (let k = 0; k < 900; k++) { const at = Math.random() ** 0.8 * len, n = Math.floor(at * c.sampleRate), l = Math.floor(c.sampleRate * 0.012), v = 0.35 * Math.min(1, at * 2) * Math.min(1, (len - at) / 2.5); for (let i = 0; i < l && n + i < d.length; i++) d[n + i] += (Math.random() * 2 - 1) * v * Math.exp(-i / (l / 4)) }
    const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = buf; b.type = 'bandpass'; b.frequency.value = 1500; b.Q.value = 0.6; g.gain.value = 0.3; s.connect(b).connect(g).connect(this.out); s.start(c.currentTime + 0.5)
  }
}
