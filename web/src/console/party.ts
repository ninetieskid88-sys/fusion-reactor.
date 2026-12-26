// The celebration. Fires only when the live model reports net electricity or outlasts a real record.
// tag: visual only. Slow warm light and confetti, no flashing. Sound comes from sound.ts.
import * as THREE from 'three'
const N = 700
export class Party {
  readonly group = new THREE.Group(); age = 99; big = false; muted = false; onsound?: (big: boolean) => void
  private mesh: THREE.InstancedMesh; private bits: { p: THREE.Vector3; v: number; s: number; f: number; r: THREE.Euler; d: number }[] = []
  private gold = new THREE.PointLight(0xffc46a, 0, 7, 1.4); private calm = matchMedia('(prefers-reduced-motion: reduce)').matches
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
  private sound() { this.onsound?.(this.big) }
}
