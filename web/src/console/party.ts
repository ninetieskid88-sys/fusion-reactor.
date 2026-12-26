// The celebration. Fires only when the live model reports net electricity or outlasts a real record.
// tag: visual only. Slow warm light and confetti, no flashing. Sound is made in code.
import * as THREE from 'three'
const N = 700
export class Party {
  readonly group = new THREE.Group(); age = 99; big = false; muted = false
  private mesh: THREE.InstancedMesh; private bits: { p: THREE.Vector3; v: number; s: number; f: number; r: THREE.Euler; d: number }[] = []
  private gold = new THREE.PointLight(0xffc46a, 0, 7, 1.4); private audio?: AudioContext; private calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  constructor() {
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.022, 0.012), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.35, metalness: 0.35 }), N); this.mesh.frustumCulled = false
    const C = [0xffc94a, 0xff5c9d, 0x8fd0ff, 0xf4f6f4, 0xffc94a].map((c) => new THREE.Color(c))
    for (let i = 0; i < N; i++) { this.bits.push({ p: new THREE.Vector3((Math.random() - 0.5) * 3.4, 0, -0.75 + Math.random() * 1.5), v: 0.32 + Math.random() * 0.3, s: Math.random() * 6.3, f: 1 + Math.random() * 2, r: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), d: Math.random() * 3.5 }); this.mesh.setColorAt(i, C[i % 5]) }
    this.gold.position.set(0, 2.6, 0.5); this.mesh.visible = false; this.group.add(this.mesh, this.gold)
  }
  get on() { return this.age < 9 }
  start(big: boolean) { this.age = 0; this.big = big; this.mesh.visible = !this.calm; this.mesh.count = big ? N : 260; this.sound() }
  step(dt: number) {
    if (this.age > 12) { this.mesh.visible = false; this.gold.intensity = 0; return }
    this.age += dt; this.gold.intensity = (this.big ? 9 : 5) * Math.min(1, this.age / 0.8) * Math.min(1, Math.max(0, (9 - this.age) / 3))
    if (!this.mesh.visible) return
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), none = new THREE.Vector3(0, 0, 0)
    this.bits.forEach((b, i) => { const t = this.age - b.d, y = 2.95 - b.v * t; p.set(b.p.x + 0.07 * Math.sin(t * b.f + b.s), y, b.p.z + 0.05 * Math.cos(t * b.f * 0.8 + b.s)); q.setFromEuler(e.set(b.r.x + t * b.f * 2, b.r.y + t * b.f, 0)); this.mesh.setMatrixAt(i, m.compose(p, q, t < 0 || y < 0.86 ? none : one)) })
    this.mesh.instanceMatrix.needsUpdate = true
  }
  private sound() {
    if (this.muted) return
    try {
      const a = (this.audio ??= new AudioContext()), t0 = a.currentTime + 0.05, out = a.createGain(); void a.resume(); out.gain.value = 0.22; out.connect(a.destination)
      ;[523.25, 659.25, 783.99, 1046.5].slice(0, this.big ? 4 : 3).forEach((f, i) => { const o = a.createOscillator(), g = a.createGain(), t = t0 + i * 0.16; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 2.2); o.connect(g).connect(out); o.start(t); o.stop(t + 2.3) })
      if (!this.big) return
      const len = 5, buf = a.createBuffer(1, a.sampleRate * len, a.sampleRate), d = buf.getChannelData(0) // a small crowd clapping: thousands of short noise bursts
      for (let k = 0; k < 900; k++) { const at = Math.random() ** 0.8 * len, n = Math.floor(at * a.sampleRate), l = Math.floor(a.sampleRate * 0.012), v = 0.35 * Math.min(1, at * 2) * Math.min(1, (len - at) / 2.5); for (let i = 0; i < l && n + i < d.length; i++) d[n + i] += (Math.random() * 2 - 1) * v * Math.exp(-i / (l / 4)) }
      const s = a.createBufferSource(), b = a.createBiquadFilter(); s.buffer = buf; b.type = 'bandpass'; b.frequency.value = 1500; b.Q.value = 0.6; s.connect(b).connect(out); s.start(t0 + 0.5)
    } catch { /* no sound available: the lights still work */ }
  }
}
