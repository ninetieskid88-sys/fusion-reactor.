// tag: visual only. The operator's coffee and clipboard. Sip it, run out, ask for a refill. It changes nothing in the physics.
import * as THREE from 'three'
import { canvasTex } from './room'
import type { Sound } from './sound'
export const SIPS = 6
const HOME = new THREE.Vector3(1.15, -0.07, 0.004), H = 0.088, R = 0.038, FONT = '"Barlow Condensed","Arial Narrow",Arial,sans-serif'
const KEY = 'fusion-coffee', ease = (x: number) => x * x * (3 - 2 * x)
export type Note = { text: string; done?: boolean }
export class Coffee {
  left = SIPS; cups = 0; state: 'ready' | 'sipping' | 'coming' | 'pouring' = 'ready'
  private t = 0; private warm = 1; private shown = 1; private gulped = false
  private mug = new THREE.Group(); private brew: THREE.Mesh; private stream: THREE.Mesh; private steam: THREE.Sprite[] = []; private home = new THREE.Vector3(); private rest = new THREE.Quaternion(); private paper: ReturnType<typeof canvasTex>; private was = ''
  constructor(private room: { scene: THREE.Scene; desk: THREE.Group; pick: THREE.Object3D[]; sections: Record<string, THREE.Mesh> }, private sound: Sound, private calm: boolean, private say: (line: 'coffee' | 'poured' | 'empty' | 'full' | 'notnow') => void) {
    try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}'); if (s.day === new Date().toDateString() && Number.isFinite(s.cups)) this.cups = s.cups } catch { /* starts a fresh count */ }
    const { scene, desk, pick, sections } = room, china = new THREE.MeshPhysicalMaterial({ color: 0xe9e4d8, roughness: 0.28, clearcoat: 0.6, side: THREE.DoubleSide }), dark = new THREE.MeshStandardMaterial({ color: 0x0d0e0f, roughness: 0.8 })
    const put = (g: THREE.BufferGeometry, m: THREE.Material, p: number[], parent: THREE.Object3D) => { const o = new THREE.Mesh(g, m); o.position.set(p[0], p[1], p[2]); o.receiveShadow = true; parent.add(o); return o }
    // a rubber cup holder, because the desk slopes
    put(new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.05, 0.016], [0.042, 0.018], [0.041, 0.004]].map(([a, b]) => new THREE.Vector2(a, b)), 48).rotateX(Math.PI / 2), dark, [HOME.x, HOME.y, 0.003], desk)
    // the mug stands along its own y axis
    const wall = [[0, 0.004], [0.03, 0.004], [R - 0.002, 0.012], [R, 0.03], [R, H - 0.002], [R - 0.0015, H], [R - 0.004, H - 0.002], [R - 0.004, 0.02], [R - 0.01, 0.01], [0, 0.009]]
    put(new THREE.LatheGeometry(wall.map(([a, b]) => new THREE.Vector2(a, b)), 56), china, [0, 0, 0], this.mug)
    const ear = put(new THREE.TorusGeometry(0.024, 0.0052, 12, 28, Math.PI), china, [R - 0.002, 0.045, 0], this.mug); ear.rotation.z = -Math.PI / 2
    const print = canvasTex(512, 256, (g, w) => { g.clearRect(0, 0, w, 256); g.fillStyle = '#7a1f14'; g.textAlign = 'center'; g.font = `700 104px ${FONT}`; g.fillText('1 kW', w / 2, 112); g.font = `600 70px ${FONT}`; g.fillText('or bust', w / 2, 196) })
    put(new THREE.CylinderGeometry(R + 0.0004, R + 0.0004, 0.04, 32, 1, true, -0.55, 1.1), new THREE.MeshStandardMaterial({ map: print.t, roughness: 0.35, transparent: true }), [0, 0.05, 0], this.mug)
    this.brew = put(new THREE.CircleGeometry(R - 0.0042, 40).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x1d0d05, roughness: 0.12, clearcoat: 1 }), [0, 0, 0], this.mug)
    this.stream = put(new THREE.CylinderGeometry(0.0035, 0.0025, 0.3, 12), new THREE.MeshStandardMaterial({ color: 0x2c1408, roughness: 0.2 }), [0, 0.17, 0], this.mug); this.stream.visible = false
    const puff = canvasTex(64, 64, (g) => { const k = g.createRadialGradient(32, 32, 0, 32, 32, 32); k.addColorStop(0, 'rgba(255,255,255,.55)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64) }).t
    for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, transparent: true, opacity: 0, depthWrite: false, color: 0xdfe8ee })); this.steam.push(s); this.mug.add(s) }
    const grab = put(new THREE.CylinderGeometry(0.056, 0.056, 0.12, 14), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), [0.006, 0.055, 0], this.mug); grab.userData.act = 'sip'; pick.push(grab)
    desk.updateWorldMatrix(true, false); this.home.copy(HOME).applyMatrix4(desk.matrixWorld)
    this.rest.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.18); this.mug.position.copy(this.home); this.mug.quaternion.copy(this.rest); this.mug.userData.live = true; scene.add(this.mug)
    // the clipboard
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4526, roughness: 0.75 }), steel = new THREE.MeshStandardMaterial({ color: 0xb6bcbf, roughness: 0.35, metalness: 0.9 }), cx = 1.158, cy = 0.13
    put(new THREE.BoxGeometry(0.158, 0.225, 0.005), wood, [cx, cy, 0.007], desk); this.paper = canvasTex(620, 860, () => {})
    const sheet = put(new THREE.PlaneGeometry(0.144, 0.2), new THREE.MeshStandardMaterial({ map: this.paper.t, emissiveMap: this.paper.t, emissive: 0xffffff, emissiveIntensity: 0.28, roughness: 0.9 }), [cx, cy - 0.007, 0.0101], desk); sheet.userData.act = 'clipboard'; pick.push(sheet)
    put(new THREE.BoxGeometry(0.062, 0.016, 0.007), steel, [cx, cy + 0.1, 0.0125], desk); put(new THREE.CylinderGeometry(0.0045, 0.0045, 0.066, 14).rotateZ(Math.PI / 2), steel, [cx, cy + 0.108, 0.015], desk)
    const plate = (w: number, h: number, x: number, y: number) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial()); o.position.set(x, y, 0.03); o.visible = false; o.userData.section = true; desk.add(o); return o }
    sections.coffee = plate(0.26, 0.24, 1.15, -0.095); sections.clipboard = plate(0.165, 0.23, cx, cy); desk.updateWorldMatrix(true, true); this.pose(0)
  }
  get words() { return this.state === 'coming' ? 'on its way' : this.state === 'pouring' ? 'being poured' : this.left ? `${this.left} ${this.left > 1 ? 'sips' : 'sip'} left` : 'empty' }
  sip() {
    if (this.state !== 'ready') return
    if (!this.left) { this.say('empty'); return }
    this.state = 'sipping'; this.t = 0; this.gulped = false
  }
  refill(emergency: boolean) {
    if (emergency) { this.say('notnow'); return }
    if (this.state === 'coming' || this.state === 'pouring') return
    if (this.left === SIPS) { this.say('full'); return }
    if (this.state === 'sipping') { if (!this.gulped) this.left--; this.gulped = true }
    this.state = 'coming'; this.t = 0; this.say('coffee'); this.sound.steps()
  }
  step(dt: number, now: number, eye: THREE.Camera) {
    this.t += dt; let near = 0
    if (this.state === 'sipping') {
      const T = this.calm ? 0.7 : 2.8, x = this.t / T; if (!this.gulped && x > 0.42) { this.gulped = true; this.left--; this.sound.sip() }
      if (!this.calm) near = x < 0.35 ? ease(x / 0.35) : x < 0.68 ? 1 : x < 1 ? 1 - ease((x - 0.68) / 0.32) : 0
      if (x >= 1) { this.state = 'ready'; this.sound.mug(); if (!this.left) this.say('empty') }
    } else if (this.state === 'coming' && this.t > 5) { this.state = 'pouring'; this.t = 0; this.shown = this.left / SIPS; this.sound.pour() }
    else if (this.state === 'pouring' && this.t > 3) { this.state = 'ready'; this.left = SIPS; this.warm = 1; this.cups++; this.say('poured'); try { localStorage.setItem(KEY, JSON.stringify({ day: new Date().toDateString(), cups: this.cups })) } catch { /* private window */ } }
    this.warm = Math.max(0, this.warm - dt / 480) // stops steaming after eight minutes
    const goal = this.state === 'pouring' ? this.shown + (1 - this.shown) * 1 : this.left / SIPS; if (this.state === 'pouring') this.shown = Math.min(1, this.shown + dt / 3 * (goal > this.shown ? 1 : 0)); else this.shown += (goal - this.shown) * Math.min(1, dt * 4)
    this.stream.visible = this.state === 'pouring' && this.t > 0.15 && this.t < 2.9; this.pose(near, eye)
    this.steam.forEach((s, i) => { const a = (now * 0.16 + i / 6) % 1, k = this.shown > 0.05 ? this.warm : 0; s.position.set(0.012 * Math.sin(now * 0.7 + i * 2 + a * 4), 0.02 + 0.06 * this.shown + a * 0.13, 0.01 * Math.cos(now * 0.6 + i)); s.scale.setScalar(0.03 + a * 0.05); s.material.opacity = 0.34 * k * Math.sin(a * Math.PI) })
  }
  private pose(near: number, eye?: THREE.Camera) {
    const v = Math.max(0, this.shown); this.brew.visible = v > 0.01; this.brew.position.y = 0.012 + (H - 0.024) * v; this.brew.scale.setScalar(v < 0.12 ? 0.86 : 1)
    this.mug.position.copy(this.home); this.mug.quaternion.copy(this.rest); if (!near || !eye) return
    const mouth = new THREE.Vector3(0, -0.135, -0.24).applyQuaternion(eye.quaternion).add(eye.position), lift = Math.sin(near * Math.PI) * 0.06, side = new THREE.Vector3(1, 0, 0).applyQuaternion(eye.quaternion)
    this.mug.position.lerp(mouth, near); this.mug.position.y += lift; this.mug.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(side, 0.75 * Math.max(0, near - 0.5) * 2))
  }
  /** The notes on the clipboard, all read from the running program. */
  write(title: string, notes: Note[]) {
    const all = [...notes, { text: `Coffees today: ${this.cups}` }, { text: `This one: ${this.words}` }], sig = title + JSON.stringify(all); if (sig === this.was) return; this.was = sig
    this.paper.redraw((g, w, h) => {
      g.fillStyle = '#efe9d8'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(70,110,150,.28)'; g.lineWidth = 2; for (let y = 168; y < h - 20; y += 58) { g.beginPath(); g.moveTo(26, y); g.lineTo(w - 26, y); g.stroke() }
      g.fillStyle = '#20303a'; g.textAlign = 'left'; g.font = `700 58px ${FONT}`; g.fillText(title, 34, 112)
      let y = 210; g.font = `600 41px ${FONT}`
      for (const n of all) {
        const x = n.done === undefined ? 34 : 88; if (n.done !== undefined) { g.strokeStyle = '#20303a'; g.lineWidth = 4; g.strokeRect(36, y - 30, 32, 32); if (n.done) { g.strokeStyle = '#1d6b3c'; g.lineWidth = 7; g.beginPath(); g.moveTo(41, y - 15); g.lineTo(51, y - 4); g.lineTo(72, y - 36); g.stroke() } }
        g.fillStyle = '#1b2b45'; let line = ''; for (const word of n.text.split(' ')) { if (line && g.measureText(line + ' ' + word).width > w - x - 28) { g.fillText(line, x, y); y += 58; line = word } else line = line ? line + ' ' + word : word } g.fillText(line, x, y); y += 58
      }
    })
  }
}
