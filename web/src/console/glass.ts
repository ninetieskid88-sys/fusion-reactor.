// The window failing: shards, then cold fog rolling in. Whether it fails is worked out in hazards.ts. How it looks is tag: visual only.
import * as THREE from 'three'
const N = 260
export class Glass {
  readonly group = new THREE.Group(); age = 99; broken = false; /** 0 to 1: gas seeping round the frame of a window that held. */ seep = 0; private shards: THREE.InstancedMesh; private bits: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Vector3; s: number }[] = []; private fog: THREE.Sprite[] = []; private amount = 0
  constructor(private at: { x: number; y: number; z: number; r: number }, private calm: boolean) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.4, 0, 0.6, -0.2, 0, 0, 0.6, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3))
    this.shards = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xbfd2c4, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }), N); this.shards.frustumCulled = false; this.shards.visible = false
    const c = document.createElement('canvas'); c.width = c.height = 128; const k = c.getContext('2d')!; for (let i = 0; i < 26; i++) { const x = 64 + (Math.random() - 0.5) * 56, y = 64 + (Math.random() - 0.5) * 56, q = 14 + Math.random() * 26, h = k.createRadialGradient(x, y, 0, x, y, q); h.addColorStop(0, 'rgba(255,255,255,.13)'); h.addColorStop(1, 'rgba(255,255,255,0)'); k.fillStyle = h; k.fillRect(0, 0, 128, 128) }
    const t = new THREE.CanvasTexture(c); for (let i = 0; i < 16; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: 0xc4ccd0, transparent: true, opacity: 0, depthWrite: false, rotation: Math.random() * 6 })); s.visible = false; this.fog.push(s); this.group.add(s) }
    this.group.add(this.shards)
  }
  burst() {
    this.age = 0; this.broken = true; this.shards.visible = !this.calm; this.bits = []
    for (let i = 0; i < N; i++) { const a = Math.random() * 6.283, q = Math.sqrt(Math.random()) * this.at.r * 0.95, sp = 2.2 + Math.random() * 5.5; this.bits.push({ p: new THREE.Vector3(this.at.x, this.at.y + q * Math.sin(a), this.at.z + q * Math.cos(a)), v: new THREE.Vector3(sp, 0.4 + Math.random() * 1.4 + q * Math.sin(a), q * Math.cos(a) * 1.5 + Math.random() - 0.5), r: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 6), s: 0.012 + 0.07 * Math.random() ** 3 }) }
  }
  mend() { this.broken = false }
  step(dt: number, t: number) {
    this.age += dt; this.amount += ((this.broken ? 1 : this.seep) - this.amount) * (1 - Math.exp(-dt * (this.broken ? 0.7 : 0.5)))
    if (this.shards.visible) {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), floor = 0.01
      this.bits.forEach((b, i) => { if (b.p.y > floor) { b.v.y -= 9.8 * dt; b.v.multiplyScalar(1 - 0.35 * dt); b.p.addScaledVector(b.v, dt); if (b.p.y < floor) b.p.y = floor } const w = b.p.y > floor ? this.age : 0; this.shards.setMatrixAt(i, m.compose(b.p, q.setFromEuler(b.p.y > floor ? e.set(b.r.x * w, b.r.y * w, b.r.z) : e.set(-1.57, 0, b.r.z)), s.setScalar(b.s))) })
      this.shards.instanceMatrix.needsUpdate = true; if (!this.broken && this.amount < 0.05) this.shards.visible = false
    }
    this.fog.forEach((f, i) => { // cold helium chills the air into fog. It spreads across the room, then climbs
      f.visible = this.amount > 0.02; if (!f.visible) return
      const k = (t * 0.075 + i / this.fog.length) % 1, z = Math.sin(i * 2.4); f.position.set(this.at.x + 0.15 + 3.6 * k, this.at.y - 0.35 + 0.9 * k * k + 0.35 * Math.sin(i * 1.7), this.at.z - 0.55 * k + z * (0.4 + 0.6 * k)); f.scale.setScalar(0.7 + 1.9 * k); f.material.rotation = i + t * 0.05 * (i % 2 ? 1 : -1); f.material.opacity = 0.75 * this.amount * Math.sin(Math.PI * k) ** 0.8
    })
  }
}
