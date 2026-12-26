// Draws the ion simulation. Every dot sits exactly where the simulation put that ion; nothing is invented here.
import * as THREE from 'three'
import type { IonSetup } from '../physics/ions'
import IonWorker from '../physics/ions.worker?worker&inline'
import type { IonFrame } from '../physics/ions.worker'
import { PLASMA } from './reactor'
const TRAILS = 36, KEEP = 150
export const COUNT = 20000
const RAMP = `vec3 ramp(float k){return mix(mix(vec3(1.,.32,.08),vec3(1.,.9,.7),smoothstep(0.,48.,k)),vec3(.35,.65,1.),smoothstep(48.,130.,k));}`

export class IonLayer {
  group = new THREE.Group(); alive = 0; seconds = 0; sample = 0; on = false; onframe?: () => void
  set: IonSetup = { count: COUNT, seed: 1, radius: 0.066, halfLength: 0.62, B0: 5, keV: 10 }
  private worker = new IonWorker(); private busy = false
  private pts: THREE.BufferAttribute; private hist: Float32Array[] = []; private seg: THREE.BufferAttribute; private segGeo = new THREE.BufferGeometry()
  readonly uniforms = { uPx: { value: 800 }, uEnergy: { value: 0 }, uKeV: { value: 32 } }
  constructor() {
    const g = (this.geo = new THREE.BufferGeometry())
    this.pts = new THREE.BufferAttribute(new Float32Array(COUNT * 4), 4).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('ion', this.pts); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3))
    const opt = { uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }
    const A = PLASMA.radius.toFixed(4)
    const points = new THREE.Points(g, new THREE.ShaderMaterial({ ...opt,
      vertexShader: `attribute vec4 ion;uniform float uPx,uEnergy,uKeV;varying vec3 c;${RAMP}void main(){vec4 m=viewMatrix*vec4(ion.xyz*${A},1.);gl_Position=ion.w<0.?vec4(2.,2.,2.,1.):projectionMatrix*m;float s=.0042*uPx/-m.z;gl_PointSize=clamp(s,1.3,16.);c=mix(vec3(1.,.62,.7),ramp(ion.w/uKeV*32.),uEnergy)*min(1.,s*s*.45+.12);}`,
      fragmentShader: 'varying vec3 c;void main(){float r=length(gl_PointCoord-.5)*2.;float a=exp(-r*r*3.5)*(1.-smoothstep(.8,1.,r));gl_FragColor=vec4(c*a*1.5,1.);}' }))
    this.seg = new THREE.BufferAttribute(new Float32Array(TRAILS * KEEP * 2 * 4), 4).setUsage(THREE.DynamicDrawUsage)
    this.segGeo.setAttribute('p', this.seg); this.segGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAILS * KEEP * 2 * 3), 3))
    const lines = new THREE.LineSegments(this.segGeo, new THREE.ShaderMaterial({ ...opt,
      vertexShader: `attribute vec4 p;varying float a;void main(){a=p.w;gl_Position=projectionMatrix*viewMatrix*vec4(p.xyz*${A},1.);}`,
      fragmentShader: 'varying float a;void main(){gl_FragColor=vec4(vec3(.7,.9,1.)*a*a*1.6,1.);}' }))
    points.frustumCulled = lines.frustumCulled = false; points.renderOrder = 6; lines.renderOrder = 7; this.group.add(points, lines)
    this.worker.onmessage = (e: MessageEvent<IonFrame>) => this.receive(e.data)
    this.show(false)
  }
  get points() { return (this.pts.array as Float32Array).subarray(0, 4 * this.set.count) }
  private count = COUNT; private geo!: THREE.BufferGeometry
  /** Follow fewer or more test ions. Takes effect at once by restarting the same sample. */
  setCount(n: number) { if (n === this.count) return; this.count = n; this.on = false; this.geo.setDrawRange(0, n) }
  private pending = 0; wanted = true; private done = 0; private since = 0
  show(on: boolean) { this.group.visible = on && this.wanted }
  /** Show the ions of one recorded sample after a given number of steps. Same seed and steps, same picture, live or replayed. */
  follow(want: { set: Omit<IonSetup, 'count'>; steps: number } | null, now: number) {
    if (!want) { if (this.on) { this.on = false; this.show(false) } return }
    const fresh = !this.on || want.set.seed !== this.set.seed
    if (fresh || (want.steps < this.done - 1 && !this.busy && now - this.since > 0.3)) { // new sample, or a rewind: start again from the seed
      this.set = { ...want.set, count: this.count }; if (fresh) this.show(false); this.sample++; this.since = now; this.hist = []; this.uniforms.uKeV.value = want.set.keV
      this.done = 1; this.pending++; this.busy = true; this.on = true; this.worker.postMessage({ setup: this.set, steps: 1 })
    } else if (!this.busy && want.steps > this.done) { const n = Math.min(want.steps - this.done, 400); this.done += n; this.busy = true; this.pending++; this.worker.postMessage({ steps: n }) }
  }
  private receive(f: IonFrame) {
    if (--this.pending > 0 || f.points.length !== 4 * this.set.count) return // an older sample, already replaced
    this.busy = false; this.show(this.on); this.alive = f.alive; this.seconds = f.seconds
    ;(this.pts.array as Float32Array).set(f.points); this.pts.needsUpdate = true
    for (let s = 0; s < f.steps; s++) this.hist.push(f.trail.subarray(s * TRAILS * 3, (s + 1) * TRAILS * 3))
    if (this.hist.length > KEEP) this.hist.splice(0, this.hist.length - KEEP)
    const a = this.seg.array as Float32Array; let o = 0
    for (let s = 1; s < this.hist.length; s++) { const p = this.hist[s - 1], q = this.hist[s], f0 = 1 - (this.hist.length - s) / KEEP
      for (let i = 0; i < TRAILS; i++) { const j = 3 * i; if (Number.isNaN(q[j])) continue
        a[o] = p[j]; a[o + 1] = p[j + 1]; a[o + 2] = p[j + 2]; a[o + 4] = q[j]; a[o + 5] = q[j + 1]; a[o + 6] = q[j + 2]; a[o + 3] = a[o + 7] = f0; o += 8 } }
    this.segGeo.setDrawRange(0, o / 4); this.seg.needsUpdate = true; this.onframe?.()
  }
}
