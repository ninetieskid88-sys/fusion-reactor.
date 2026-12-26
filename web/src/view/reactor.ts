// tag: visual only. Builds the vessel interior. Units: vessel radius = 1, axis along x.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { METAL_F, METAL_V, PLASMA_F, PLASMA_V } from './glsl'

export function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
type V3 = [number, number, number]
class Batch {
  m: THREE.Matrix4[] = []; tint: number[] = []; mat: number[] = []
  constructor(public geo: THREE.BufferGeometry, public light?: THREE.BufferGeometry) {}
  add(m: THREE.Matrix4, tint: V3, rough: number, metal = 1, emis = 0) { this.m.push(m); this.tint.push(...tint); this.mat.push(rough, metal, emis) }
  build(material: THREE.Material) {
    const g = this.geo.clone()
    g.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(this.tint), 3))
    g.setAttribute('aMat', new THREE.InstancedBufferAttribute(new Float32Array(this.mat), 3))
    const mesh = new THREE.InstancedMesh(g, material, this.m.length)
    if (this.light) { const l = this.light.clone(); l.setAttribute('aTint', g.attributes.aTint); l.setAttribute('aMat', g.attributes.aMat); mesh.userData = { full: g, light: l } }
    this.m.forEach((m, i) => mesh.setMatrixAt(i, m)); mesh.frustumCulled = false
    return mesh
  }
}
/** A bevelled plate with only the faces that can be seen from inside: 18 triangles instead of 300 to 588. */
function plateGeo(w: number, h: number, d: number, b: number) {
  const X = w / 2, Y = h / 2, Z = d / 2, P: number[] = [], N: number[] = []
  const quad = (n: V3, ...v: V3[]) => { for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...v[i]); N.push(...n) } }, q = Math.SQRT1_2
  quad([0, 0, 1], [-X + b, -Y + b, Z], [X - b, -Y + b, Z], [X - b, Y - b, Z], [-X + b, Y - b, Z])
  for (const s of [1, -1]) {
    quad([s * q, 0, q], [s * (X - b), -Y + b, Z], [s * X, -Y, Z - b], [s * X, Y, Z - b], [s * (X - b), Y - b, Z]); quad([s, 0, 0], [s * X, -Y, Z - b], [s * X, -Y, -Z], [s * X, Y, -Z], [s * X, Y, Z - b])
    quad([0, s * q, q], [X - b, s * (Y - b), Z], [X, s * Y, Z - b], [-X, s * Y, Z - b], [-X + b, s * (Y - b), Z]); quad([0, s, 0], [X, s * Y, Z - b], [X, s * Y, -Z], [-X, s * Y, -Z], [-X, s * Y, Z - b])
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((P.length / 3) * 2).fill(0), 2)); return g
}
/** Frame on the wall: local x along the vessel, y around it, z pointing inward. */
function wall(x: number, th: number, r: number, size: V3 = [1, 1, 1], tilt: V3 = [0, 0, 0]) {
  const n = new THREE.Vector3(0, -Math.sin(th), -Math.cos(th)), ex = new THREE.Vector3(1, 0, 0), ey = n.clone().cross(ex)
  const m = new THREE.Matrix4().makeBasis(ex, ey, n).setPosition(x, r * Math.sin(th), r * Math.cos(th))
  return m.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...tilt))).scale(new THREE.Vector3(...size))
}
/** Drawn size of the plasma. `half` follows the shot's real length-to-radius ratio. */
export const PLASMA = { radius: 0.4, half: 3.76 }
const ROWS = 40, PITCH = 0.14, DTH = (2 * Math.PI) / ROWS

export function buildReactor() {
  const rand = rng(7), scene = new THREE.Scene()
  scene.background = new THREE.Color(0x010102)
  const lamps = [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()]
  const uniforms = {
    uTime: { value: 0 }, uPower: { value: 1 }, uPlasma: { value: new THREE.Vector2(PLASMA.radius, PLASMA.half) },
    uGlow: { value: new THREE.Vector3(1, 0.09, 0.4) }, uLamps: { value: lamps }, uTurb: { value: 1 }, uFog: { value: 0.4 }, uClip: { value: 99 }, uWallK: { value: 300 }, uMelt: { value: 0 }, uSteps: { value: 88 }, uVP: { value: new THREE.Matrix4() },
  }
  const metal = new THREE.ShaderMaterial({ uniforms, vertexShader: METAL_V, fragmentShader: METAL_F, side: THREE.DoubleSide })

  const tile = new Batch(new RoundedBoxGeometry(PITCH * 0.955, DTH * 0.955, 0.05, 2, 0.011), plateGeo(PITCH * 0.955, DTH * 0.955, 0.05, 0.007))
  const block = new Batch(new RoundedBoxGeometry(1, 1, 1, 3, 0.13), plateGeo(1, 1, 1, 0.09)), box = new Batch(new RoundedBoxGeometry(1, 1, 1, 2, 0.06), new THREE.BoxGeometry(1, 1, 1))
  const bolt = new Batch(new THREE.CylinderGeometry(1, 1, 1, 6).rotateX(Math.PI / 2), new THREE.CylinderGeometry(1, 1, 1, 5).rotateX(Math.PI / 2)), disc = new Batch(new THREE.CylinderGeometry(1, 1, 1, 40).rotateX(Math.PI / 2))
  const ring = new Batch(new THREE.TorusGeometry(1, 0.13, 14, 56)), pipe = new Batch(new THREE.CylinderGeometry(1, 1, 1, 10).rotateZ(Math.PI / 2))
  const hoop = new Batch(new THREE.TorusGeometry(1, 0.012, 10, 180).rotateY(Math.PI / 2), new THREE.TorusGeometry(1, 0.012, 5, 72).rotateY(Math.PI / 2))
  const steel = (k = 1): V3 => { const g = (0.5 + 0.3 * rand()) * k, w = rand() * 0.05; return [g + w, g + 0.015, g + 0.03 - w * 0.4] }
  const dark: V3 = [0.035, 0.036, 0.04], copper: V3 = [0.85, 0.44, 0.25]

  // Which wall patches are taken by something other than tiles: [module, first col, cols, first row, rows]
  const grilles = [[-1, 1, 4, 18, 5], [1, 1, 4, 18, 5], [-1, 1, 4, 5, 5], [1, 1, 4, 32, 5], [-2, 1, 4, 11, 5], [2, 1, 4, 26, 5], [0, 1, 4, 27, 5], [3, 1, 4, 18, 5], [-3, 1, 4, 20, 5], [4, 1, 4, 8, 5], [-4, 1, 4, 30, 5], [3, 1, 4, 5, 5], [-3, 1, 4, 32, 5]]
  const ports = [[0, 2, 2, 14, 2], [-1, 2, 2, 26, 2], [1, 2, 2, 12, 2], [-2, 2, 2, 20, 2], [2, 2, 2, 17, 2], [1, 2, 2, 27, 2], [-1, 2, 2, 12, 2], [3, 2, 2, 14, 2], [-3, 2, 2, 13, 2], [4, 2, 2, 22, 2], [-4, 2, 2, 16, 2]]
  const lampPorts = new Set([0, 3, 4, 7, 8])
  const taken = (m: number, c: number, r: number) =>
    [...grilles, ...ports].some((q) => q[0] === m && c >= q[1] && c < q[1] + q[2] && (r - q[3] + ROWS) % ROWS < q[4]) || (m === 0 && (r <= 3 || r >= ROWS - 3)) // big window

  // backing wall, open at the window
  const back = new Batch(new THREE.CylinderGeometry(1.05, 1.05, 5.0, 96, 1, true).rotateZ(Math.PI / 2))
  back.geo = new THREE.BoxGeometry(1, 1, 1)
  for (let m = -4; m <= 4; m++) for (let r = 0; r < ROWS; r++) if (!(m === 0 && (r <= 3 || r >= ROWS - 3))) back.add(wall(m, r * DTH, 1.055, [1.01, DTH * 1.09, 0.02]), dark, 0.7, 0.5)

  for (let m = -4; m <= 4; m++) for (let c = 0; c < 6; c++) for (let r = 0; r < ROWS; r++) {
    if (taken(m, c, r)) continue
    const x = m + (c - 2.5) * PITCH, th = r * DTH, j = (): number => (rand() - 0.5) * 0.045
    const worn = rand() < 0.07
    tile.add(wall(x, th, 1.0 + (rand() - 0.5) * 0.006, [1, 1, 1], [j(), j(), 0]), worn ? [0.3, 0.28, 0.27] : steel(), 0.2 + 0.22 * rand())
    bolt.add(wall(x, th, 0.973, [0.0105, 0.0105, 0.006]), dark, 0.5)
    bolt.add(wall(x, th, 0.9725, [0.006, 0.006, 0.008], [0, 0, rand() * 3]), [0.6, 0.6, 0.6], 0.25)
  }
  // limiter ribs, standing proud of the wall, with brackets and pipework down both sides
  const NB = 72
  for (let k = -4.5; k <= 4.5; k++) for (let i = 0; i < NB; i++) {
    const th = (i / NB) * 2 * Math.PI, g = steel(1.18)
    block.add(wall(k, th, 0.955, [0.092, (0.955 * 2 * Math.PI) / NB * 0.95, 0.075], [0, (rand() - 0.5) * 0.02, 0]), g, 0.17 + 0.1 * rand())
    if (Math.abs(k) > 0.6 || !(th < 0.55 || th > 5.73)) for (const s of [-1, 1]) {
      box.add(wall(k + s * 0.066, th, 1.0, [0.022, 0.05, 0.055]), i % 3 ? [0.32, 0.32, 0.34] : [0.55, 0.5, 0.42], 0.35)
      if (i % 2) bolt.add(wall(k + s * 0.066, th, 0.969, [0.0075, 0.0075, 0.01], [0, 0, rand()]), [0.7, 0.7, 0.7], 0.2)
    }
  }
  for (let k = -4.5; k <= 4.5; k++) for (const s of [-1, 1]) if (Math.abs(k) > 0.6) hoop.add(new THREE.Matrix4().makeScale(1, 0.978, 0.978).setPosition(k + s * 0.074, 0, 0), copper, 0.22)
  // louvred heating antennas
  for (const [m, c, nc, r0, nr] of grilles) {
    const w = nc * PITCH, x = m + (c + nc / 2 - 3) * PITCH, th0 = (r0 - 0.5) * DTH, span = nr * DTH, n = nr * 5
    for (let i = 0; i < n; i++) box.add(wall(x, th0 + span * (i + 0.5) / n, 0.99, [w * 0.86, 0.008, 0.05], [0.62, 0, 0]), steel(0.95), 0.2)
    for (let i = 0; i < nr * 2; i++) for (const s of [-1, 1]) block.add(wall(x + s * w * 0.465, th0 + span * (i + 0.5) / (nr * 2), 0.975, [w * 0.075, DTH * 0.47, 0.07]), steel(), 0.2)
    for (const s of [0, 1]) for (let i = 0; i < 6; i++) block.add(wall(x + ((i + 0.5) / 6 - 0.5) * w, th0 + span * s, 0.97, [w / 6 * 0.95, 0.032, 0.075]), steel(), 0.18)
    for (const f of [-0.17, 0.17]) for (let i = 0; i < nr * 3; i++) box.add(wall(x + f * w, th0 + span * (i + 0.5) / (nr * 3), 0.962, [0.01, DTH / 3, 0.012]), copper, 0.25)
  }
  // round diagnostic ports, some with inspection lamps
  let li = 0
  ports.forEach(([m, c, nc, r0, nr], i) => {
    const x = m + (c + nc / 2 - 3) * PITCH, th = (r0 + (nr - 1) / 2) * DTH, lit = lampPorts.has(i)
    box.add(wall(x, th, 1.0, [nc * PITCH * 0.97, nr * DTH * 0.97, 0.04]), steel(0.8), 0.3)
    ring.add(wall(x, th, 0.972, [0.108, 0.108, 0.16]), steel(1.2), 0.15)
    disc.add(wall(x, th, 0.975, [0.098, 0.098, 0.012]), [0.02, 0.022, 0.03], 0.08, 0.2)
    if (lit) { disc.add(wall(x, th, 0.965, [0.03, 0.03, 0.02]), [1, 1, 1], 0.2, 1, 1); ring.add(wall(x, th, 0.962, [0.04, 0.04, 0.08]), steel(), 0.2)
      lamps[li++].set(x, 0.9 * Math.sin(th), 0.9 * Math.cos(th), 0.2) }
    for (let b = 0; b < 12; b++) { const a = (b / 12) * 6.283; bolt.add(wall(x, th, 0.965).multiply(new THREE.Matrix4().makeTranslation(0.123 * Math.cos(a), 0.123 * Math.sin(a), 0)).scale(new THREE.Vector3(0.0085, 0.0085, 0.02)), steel(1.2), 0.2) }
  })
  // stepped end rings closing down to the exhaust throat
  for (const s of [-1, 1]) {
    const rings: V3[] = [[0.9, 0.0, 56], [0.77, 0.07, 48], [0.64, 0.15, 40], [0.51, 0.24, 32]]
    for (const [r, dx, n] of rings) {
      for (let i = 0; i < n; i++) {
        const th = (i / n) * 2 * Math.PI, face = new THREE.Matrix4().makeRotationY((s * Math.PI) / 2 * 1)
        const m = wall(s * (4.56 + dx), th, r); m.multiply(face).multiply(new THREE.Matrix4().makeRotationX(0)).scale(new THREE.Vector3(0.118, (r * 6.283) / n * 0.95, 0.05))
        block.add(m, steel(1.05), 0.2 + 0.1 * rand())
      }
      hoop.add(new THREE.Matrix4().makeScale(1.6, r - 0.066, r - 0.066).setPosition(s * (4.55 + dx), 0, 0), copper, 0.2)
    }
    for (let i = 0; i < 28; i++) for (let j = 0; j < 4; j++) box.add(wall(s * (4.86 + j * 0.13), (i / 28) * 6.283, 0.45, [0.12, 0.096, 0.03]), steel(0.7), 0.25)
  }
  // the big window: port tube, bolted flange and frame
  const WZ = 1.0, WR = 0.4
  const lathe = (pts: [number, number][]) => new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), 128).rotateX(Math.PI / 2)
  const flange = new Batch(lathe([[WR, -0.12], [WR, -0.02], [WR + 0.014, 0], [WR + 0.014, 0.05], [WR, 0.07], [WR, 0.13], [WR + 0.014, 0.15], [WR + 0.014, 0.2], [WR, 0.22], [WR, 0.34], [WR + 0.012, 0.36], [WR + 0.05, 0.36], [WR + 0.055, 0.4], [WR + 0.065, 0.41], [WR + 0.21, 0.41], [WR + 0.225, 0.395], [WR + 0.225, 0.3], [0.68, 0.3], [0.68, 0.2]]))
  flange.add(new THREE.Matrix4().makeTranslation(0, 0, WZ), [0.5, 0.5, 0.52], 0.24)
  const plateShape = new THREE.Shape([new THREE.Vector2(-0.43, -0.52), new THREE.Vector2(0.43, -0.52), new THREE.Vector2(0.43, 0.52), new THREE.Vector2(-0.43, 0.52)])
  plateShape.holes.push(new THREE.Path().absarc(0, 0, WR, 0, Math.PI * 2, true))
  const plate = new Batch(new THREE.ExtrudeGeometry(plateShape, { depth: 0.03, bevelSize: 0.006, bevelThickness: 0.006, curveSegments: 90 }))
  plate.add(new THREE.Matrix4().makeTranslation(0, 0, WZ - 0.13), [0.45, 0.45, 0.47], 0.25)
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * 6.283, at = (r: number, z: number, s: V3) => new THREE.Matrix4().makeTranslation(r * Math.cos(a), r * Math.sin(a), z).multiply(new THREE.Matrix4().makeRotationZ(a * 3)).scale(new THREE.Vector3(...s))
    disc.add(at(WR + 0.138, WZ + 0.415, [0.031, 0.031, 0.012]), [0.6, 0.6, 0.6], 0.2)
    bolt.add(at(WR + 0.138, WZ + 0.433, [0.0235, 0.0235, 0.034]), [0.62, 0.6, 0.56], 0.22)
    disc.add(at(WR + 0.138, WZ + 0.455, [0.011, 0.011, 0.03]), [0.5, 0.5, 0.5], 0.3)
  }
  // outside of the machine: shell plates, stiffeners, field coils, pipework
  const shell = new Batch(new RoundedBoxGeometry(1, 1, 1, 2, 0.02), new THREE.BoxGeometry(1, 1, 1)), OR = 1.3
  for (let k = -7; k <= 7; k++) for (let i = 0; i < 28; i++) {
    const th = (i / 28) * 6.283; if (Math.abs(k) <= 1 && (i <= 3 || i >= 25)) continue
    shell.add(wall(k * 0.62, th, OR, [0.612, (OR * 6.283) / 28 * 1.0, 0.03]), [0.33, 0.35, 0.37], 0.34)
  }
  const face = new THREE.Shape([new THREE.Vector2(-0.93, -0.95), new THREE.Vector2(0.93, -0.95), new THREE.Vector2(0.93, 0.95), new THREE.Vector2(-0.93, 0.95)])
  face.holes.push(new THREE.Path().absarc(0, 0, 0.6, 0, Math.PI * 2, true))
  const front = new Batch(new THREE.ExtrudeGeometry(face, { depth: 0.04, bevelSize: 0.01, bevelThickness: 0.01, curveSegments: 90 }))
  front.add(new THREE.Matrix4().makeTranslation(0, 0, 1.26), [0.3, 0.32, 0.34], 0.36)
  for (const sx of [-1, 1]) for (let i = 0; i < 15; i++) { bolt.add(new THREE.Matrix4().makeTranslation(sx * 0.875, -0.88 + i * 0.1257, 1.32).scale(new THREE.Vector3(0.018, 0.018, 0.03)), [0.6, 0.6, 0.58], 0.25) }
  for (const sy of [-1, 1]) for (let i = 0; i < 13; i++) bolt.add(new THREE.Matrix4().makeTranslation(-0.75 + i * 0.125, sy * 0.895, 1.32).scale(new THREE.Vector3(0.018, 0.018, 0.03)), [0.6, 0.6, 0.58], 0.25)
  const coil = new Batch(new THREE.TorusGeometry(1.5, 0.03, 12, 160).rotateY(Math.PI / 2), new THREE.TorusGeometry(1.5, 0.03, 5, 48).rotateY(Math.PI / 2))
  for (const x of [-3.2, -2.2, -1.22, 1.22, 2.2, 3.2]) {
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) coil.add(new THREE.Matrix4().makeScale(1, 1 + b * 0.04, 1 + b * 0.04).setPosition(x + (a - 1.5) * 0.062, 0, 0), copper, 0.28)
    for (let i = 0; i < 12; i++) for (const s of [-1, 1]) block.add(wall(x + s * 0.16, (i / 12) * 6.283 + 0.13, 1.56, [0.05, 0.16, 0.34]), [0.36, 0.38, 0.4], 0.3)
    for (let i = 0; i < 12; i++) block.add(wall(x, (i / 12) * 6.283 + 0.13, 1.735, [0.37, 0.13, 0.035]), [0.36, 0.38, 0.4], 0.3)
  }
  for (const [y, z, r] of [[1.06, 1.36, 0.035], [1.17, 1.3, 0.022], [-1.05, 1.38, 0.045], [-1.18, 1.32, 0.022]]) pipe.add(new THREE.Matrix4().makeTranslation(0, y, z).scale(new THREE.Vector3(6, r, r)), y > 0 ? [0.75, 0.78, 0.8] : copper, 0.2)
  for (const b of [shell, front, coil, pipe, back, tile, block, box, bolt, disc, ring, hoop, flange, plate]) scene.add(b.build(metal))

  const plasma = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 10, 48).rotateZ(Math.PI / 2),
    new THREE.ShaderMaterial({ uniforms, vertexShader: PLASMA_V, fragmentShader: PLASMA_F, side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
  plasma.frustumCulled = false; plasma.renderOrder = 5; scene.add(plasma)

  // Inspection robot. tag: visual only. No propellers: the vessel is a vacuum, so it uses small gas thrusters.
  const robot = new THREE.Group()
  const part = (geo: THREE.BufferGeometry, items: [V3, V3, V3, V3, number, number?][]) => {
    const b = new Batch(geo)
    for (const [p, r, s, tint, rough, em] of items) b.add(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)), tint, rough, em ? 0 : 0.85, em ?? 0)
    robot.add(b.build(metal))
  }
  const yellow: V3 = [0.95, 0.55, 0.06], grey: V3 = [0.6, 0.62, 0.64], blk: V3 = [0.05, 0.05, 0.055], H = Math.PI / 2
  part(new THREE.SphereGeometry(1, 32, 24), [[[0, 0, 0], [0, 0, 0], [0.034, 0.03, 0.042], yellow, 0.4], [[0, 0, -0.036], [0, 0, 0], [0.016, 0.016, 0.014], blk, 0.06]])
  part(new THREE.TorusGeometry(1, 0.09, 10, 48), [[[0, 0, 0], [H, 0, 0], [0.062, 0.062, 0.06], grey, 0.25], [[0, 0, -0.036], [0, 0, 0], [0.019, 0.019, 0.03], grey, 0.2], [[0, 0, 0.004], [0, 0, 0], [0.036, 0.032, 0.05], blk, 0.4]])
  part(new RoundedBoxGeometry(1, 1, 1, 3, 0.15), [[[0, 0, 0], [0, 0, 0], [0.124, 0.007, 0.011], grey, 0.3], [[0, 0, 0], [0, 0, 0], [0.011, 0.007, 0.124], grey, 0.3], [[0, 0.032, 0.006], [0, 0, 0], [0.02, 0.012, 0.036], blk, 0.4]])
  part(new THREE.CylinderGeometry(0.8, 1, 1, 20), [0.7854, 2.356, 3.927, 5.498].map((a) => [[Math.cos(a) * 0.062, 0, Math.sin(a) * 0.062], [0, 0, 0], [0.0095, 0.03, 0.0095], grey, 0.25] as [V3, V3, V3, V3, number]))
  part(new THREE.SphereGeometry(1, 16, 12), [[[-0.024, 0.014, -0.034], [0, 0, 0], [0.006, 0.006, 0.005], [1, 1, 1], 0.2, 1], [[0.024, 0.014, -0.034], [0, 0, 0], [0.006, 0.006, 0.005], [1, 1, 1], 0.2, 1]])
  scene.add(robot)
  const metalDetail = (full: boolean) => scene.traverse((o) => { if (o instanceof THREE.InstancedMesh && o.userData.light) o.geometry = full ? o.userData.full : o.userData.light })
  return { metalDetail, scene, uniforms, robot, headlamp: lamps[5] }
}
