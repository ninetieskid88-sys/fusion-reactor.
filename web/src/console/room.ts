// tag: visual only. The operator's desk: monitors, buttons, joysticks, instruments waiting for the physics.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { rng } from '../view/reactor'
import { VIDEO } from './displays'

const FONT = '"Barlow Condensed","Roboto Condensed","DIN Alternate","Arial Narrow",Arial,sans-serif'
type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void
export function canvasTex(w: number, h: number, draw: Draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d')!; draw(g, w, h)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return { t, redraw: (d: Draw = draw) => { g.clearRect(0, 0, w, h); d(g, w, h); t.needsUpdate = true } }
}
const SCREEN_V = 'varying vec2 vUv;varying vec3 vW,vN;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}'
// CCTV look: lens curve, scan lines, sensor noise, radiation speckle, signal break-up when switching.
const SCREEN_F = `uniform sampler2D feed,over;uniform float uTime,uBreak,uNoise,uLines,uDim;varying vec2 vUv;varying vec3 vW,vN;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){
  vec2 c=vUv-.5;vec2 u=c*(1.+.05*dot(c,c)*4.)*.985+.5;
  float edge=smoothstep(0.,.012,min(min(u.x,1.-u.x),min(u.y,1.-u.y)));
  float ft=floor(uTime*24.),row=floor(u.y*uLines);
  vec2 s=u;s.x+=(h(vec2(row*.2,ft))-.5)*(.0012+.12*uBreak);s.y=fract(s.y+uBreak*uBreak*.8);
  vec3 v=texture2D(feed,s).rgb;
  float l=dot(v,vec3(.3,.59,.11));v=mix(vec3(l),v,.9);v=v*.95+.018;
  v+=(h(u*vec2(613.,411.)+ft)-.5)*(uNoise+.7*uBreak);
  vec2 cell=floor(u*vec2(330.,206.));float hit=step(.99985,h(cell+ft*1.7));v+=hit*.8;
  v*=.96+.04*sin(u.y*uLines*6.2832);v*=1.-.55*dot(c,c)*1.6;
  vec4 o=texture2D(over,u);v=mix(v,o.rgb,o.a);v*=edge*uDim;
  vec3 V=normalize(cameraPosition-vW),R=reflect(-V,normalize(vN));
  float strip=smoothstep(.06,.0,abs(R.y-.62))*smoothstep(.7,.1,abs(R.x+.12));
  v+=vec3(.75,.85,1.)*strip*.05+.006;
  gl_FragColor=vec4(v,1.);}`

export interface Screen { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; tally?: THREE.MeshStandardMaterial }
export interface Stick { group: THREE.Group; x: number; y: number }

export function buildRoom(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x040506)
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.13
  const rand = rng(21), pick: THREE.Object3D[] = [], extra: THREE.Light[] = []

  // worn paint: grime, fine scratches, chipped spots
  const wear = canvasTex(1024, 1024, (g, w) => {
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, w, w)
    for (let i = 0; i < 260; i++) { const r = 30 + rand() * 150, x = rand() * w, y = rand() * w, k = g.createRadialGradient(x, y, 0, x, y, r), v = rand() < 0.5 ? 60 : 215; k.addColorStop(0, `rgba(${v},${v},${v},.1)`); k.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = k; g.fillRect(x - r, y - r, 2 * r, 2 * r) }
    for (let i = 0; i < 500; i++) { g.strokeStyle = `rgba(${rand() < 0.6 ? '40,40,40' : '240,240,240'},${0.05 + rand() * 0.2})`; g.lineWidth = 0.5 + rand(); const x = rand() * w, y = rand() * w, a = rand() * 6.3, l = 6 + rand() * 70; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke() }
    const d = g.getImageData(0, 0, w, w); for (let i = 0; i < d.data.length; i += 4) { const n = (rand() - 0.5) * 26; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n } g.putImageData(d, 0, 0)
  }).t
  wear.colorSpace = THREE.NoColorSpace; wear.wrapS = wear.wrapT = THREE.RepeatWrapping
  const paint = (c: number, rough = 0.75, metal = 0.25) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal, roughnessMap: wear, bumpMap: wear, bumpScale: 0.35 })
  const M = { body: paint(0x3b4246, 0.62, 0.45), dark: paint(0x23282a, 0.8), black: paint(0x0c0d0e, 0.6, 0.1), steel: paint(0xa8adae, 0.45, 1), rubber: new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.85 }), white: new THREE.MeshStandardMaterial({ color: 0xe8eae4 }) }

  const add = (geo: THREE.BufferGeometry, m: THREE.Material, p: number[], parent: THREE.Object3D = scene, r: number[] = [0, 0, 0]) => {
    const o = new THREE.Mesh(geo, m); o.position.set(p[0], p[1], p[2]); o.rotation.set(r[0], r[1], r[2]); o.castShadow = o.receiveShadow = true; parent.add(o); return o
  }
  const box = (x: number, y: number, z: number, r = 0.008) => new RoundedBoxGeometry(x, y, z, 3, Math.min(r, x / 2.1, y / 2.1, z / 2.1))
  const label = (text: string, size: number, p: number[], parent: THREE.Object3D, color = '#dfe3dc', plate?: string) => {
    const W = Math.max(64, text.length * 34 + 30)
    const { t } = canvasTex(W, 72, (g, w, h) => { if (plate) { g.fillStyle = plate; g.fillRect(0, 0, w, h) } g.fillStyle = color; g.font = `600 52px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 3, w - 16) })
    const o = new THREE.Mesh(new THREE.PlaneGeometry((size * W) / 72, size), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.7 })); o.position.set(p[0], p[1], p[2]); o.receiveShadow = true; parent.add(o); return o
  }

  // room shell
  add(new THREE.PlaneGeometry(9, 5), paint(0x2a3034, 0.9, 0.1), [0, 1.8, -1.75])
  for (let x = -4; x <= 4; x++) add(box(0.05, 4, 0.06), M.dark, [x * 0.95 + 0.47, 1.8, -1.72])
  add(box(8, 0.06, 0.22), M.dark, [0, 2.55, -1.6])
  for (let i = 0; i < 7; i++) add(new THREE.CylinderGeometry(0.018, 0.018, 8, 10), M.rubber, [0, 2.6 + (i % 2) * 0.03, -1.68 + i * 0.027], scene, [0, 0, Math.PI / 2])
  add(new THREE.PlaneGeometry(9, 6), paint(0x15181a, 0.9, 0), [0, 0, 0.5], scene, [-Math.PI / 2, 0, 0])

  // monitors
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); blank.needsUpdate = true
  const makeScreen = (w: number, h: number, p: number[], ry: number, rx: number, lines: number, tally = false): Screen => {
    const g = new THREE.Group(); g.position.set(p[0], p[1], p[2]); g.rotation.set(rx, ry, 0, 'YXZ'); scene.add(g)
    const f = w > 1 ? 0.02 : 0.013, d = w > 1 ? 0.05 : 0.04
    add(box(w + 2 * f, h + 2 * f + 0.02, d, 0.02), M.dark, [0, -0.01, -d / 2 - 0.012], g)
    for (const s of [-1, 1]) { add(box(w + 2 * f, f, 0.03, 0.009), M.black, [0, s * (h + f) / 2, 0], g); add(box(f, h + 2 * f, 0.03, 0.009), M.black, [s * (w + f) / 2, 0, 0], g) }
    const mat = new THREE.ShaderMaterial({ vertexShader: SCREEN_V, fragmentShader: SCREEN_F, uniforms: { feed: { value: blank }, over: { value: blank }, uTime: { value: 0 }, uBreak: { value: 0 }, uNoise: { value: w > 1 ? 0.045 : 0.07 }, uLines: { value: lines }, uDim: { value: w > 1 ? 1 : 0.85 } } })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); mesh.position.z = 0.002; g.add(mesh); pick.push(mesh)
    let tm: THREE.MeshStandardMaterial | undefined
    if (tally) { tm = new THREE.MeshStandardMaterial({ color: 0x3a0806, emissive: 0xff2212, emissiveIntensity: 0, roughness: 0.3 }); add(new THREE.SphereGeometry(0.008, 16, 12), tm, [w / 2 - 0.012, h / 2 + f / 2, 0.016], g) }
    add(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 20), M.steel, [0, 0, -0.29], g, [Math.PI / 2, 0, 0])
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.02, 0.012), new THREE.MeshBasicMaterial({ color: 0xbfe0ff })); back.position.set(0, -h / 2 - f - 0.006, -0.03); back.rotation.x = 0.5; g.add(back)
    return { mesh, mat, tally: tm }
  }
  const main = makeScreen(1.1, 0.6875, [-0.583, 1.545, -0.95], 0.1, 0, 300)
  const small = [-0.75, -0.25, 0.25, 0.75].map((x) => makeScreen(0.46, 0.2875, [x * 1.0, 2.085, -0.93], -x * 0.12, 0.13, 130, true))
  // instrument fascia, tilted back under the monitors
  const fascia = new THREE.Group(); fascia.position.set(0, 1.035, -0.6); fascia.rotation.x = -0.42; scene.add(fascia)
  add(box(2.5, 0.25, 0.06, 0.012), M.body, [0, 0, -0.03], fascia)
  for (const x of [-0.835, 0, 0.835]) { add(box(0.815, 0.225, 0.006, 0.003), M.body, [x, 0, 0.002], fascia) }
  for (const x of [-0.835, 0, 0.835]) for (const sx of [-1, 1]) for (const sy of [-1, 1]) add(new THREE.CylinderGeometry(0.005, 0.005, 0.004, 14), M.steel, [x + sx * 0.39, sy * 0.098, 0.006], fascia, [Math.PI / 2, 0, 0])
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.09, roughness: 0.04, metalness: 0 })
  const needles: Record<string, (v: number) => void> = {}
  const gauge = (x: number, name: string, unit: string, marks: string[], dial: (v: number) => number) => {
    const { t } = canvasTex(384, 384, (g) => {
      g.fillStyle = '#101416'; g.fillRect(0, 0, 384, 384); g.strokeStyle = g.fillStyle = '#e8eef0'; g.textAlign = 'center'; g.textBaseline = 'middle'
      const N = (marks.length - 1) * 5; for (let i = 0; i <= N; i++) { const a = ((-215 + (i * 250) / N) * Math.PI) / 180, big = i % 5 === 0, r = big ? 128 : 142; g.lineWidth = big ? 5 : 2; g.beginPath(); g.moveTo(192 + 158 * Math.cos(a), 192 + 158 * Math.sin(a)); g.lineTo(192 + r * Math.cos(a), 192 + r * Math.sin(a)); g.stroke(); if (big) { g.font = `600 30px ${FONT}`; g.fillText(marks[i / 5], 192 + 104 * Math.cos(a), 192 + 104 * Math.sin(a)) } }
      g.font = `600 34px ${FONT}`; g.fillText(unit, 192, 268)
    })
    add(new THREE.TorusGeometry(0.066, 0.0075, 14, 60), M.black, [x, 0.02, 0.009], fascia)
    add(new THREE.CircleGeometry(0.066, 60), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.45, roughness: 0.6 }), [x, 0.02, 0.007], fascia)
    const n = new THREE.Group(); n.userData.live = true; n.position.set(x, 0.02, 0.011); n.rotation.z = (215 * Math.PI) / 180; fascia.add(n)
    add(box(0.058, 0.0028, 0.0016, 0.0005), new THREE.MeshStandardMaterial({ color: 0xff3a24, emissive: 0xff2a14, emissiveIntensity: 0.8, roughness: 0.5 }), [0.02, 0, 0], n)
    needles[name] = (v) => { n.rotation.z = ((215 - 250 * THREE.MathUtils.clamp(dial(v), 0, 1)) * Math.PI) / 180 }
    add(new THREE.CylinderGeometry(0.0085, 0.0085, 0.006, 24), M.black, [x, 0.02, 0.013], fascia, [Math.PI / 2, 0, 0])
    const gl = add(new THREE.CircleGeometry(0.066, 48), glass, [x, 0.02, 0.017], fascia); gl.castShadow = false
    label(name, 0.0175, [x, -0.073, 0.0065], fascia)
  }
  const log = (lo: number, hi: number) => (v: number) => (v > 0 ? Math.log(v / lo) / Math.log(hi / lo) : 0)
  gauge(-1.13, 'TEMPERATURE', 'keV', ['0', '10', '20', '30', '40', '50', '60'], (v) => v / 60); gauge(-0.95, 'MAGNETIC FIELD', 'T', ['0', '4', '8', '12', '16', '20'], (v) => v / 20)
  gauge(-0.77, 'HOLD TIME', 'seconds', ['1µ', '10µ', '.1m', '1m', '10m', '.1', '1', '10'], log(1e-6, 10)); gauge(-0.59, 'HEATING', 'watts', ['.1k', '1k', '10k', '.1M', '1M', '10M', '.1G'], log(100, 1e8))
  // glass displays: a readout strip and two tablets
  const display = (w: number, h: number, pw: number, ph: number, p: number[], parent: THREE.Object3D, rx = 0) => {
    const g = new THREE.Group(); g.position.set(p[0], p[1], p[2]); g.rotation.x = rx; parent.add(g)
    add(box(w + 0.02, h + 0.02, 0.011, 0.005), new THREE.MeshPhysicalMaterial({ color: 0x050607, roughness: 0.18, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 }), [0, 0, 0], g)
    const c = canvasTex(pw, ph, () => {}); c.t.generateMipmaps = true
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: c.t, toneMapped: false })); mesh.position.z = 0.0062; g.add(mesh)
    return { mesh, w, h, pw, ph, redraw: c.redraw }
  }
  const wing = new THREE.Group(); wing.position.set(0.583, 1.545, -0.95); wing.rotation.y = -0.1; scene.add(wing)
  add(box(1.14, 0.7275, 0.05, 0.02), M.dark, [0, 0, -0.037], wing); add(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 20), M.steel, [0, 0, -0.29], wing, [Math.PI / 2, 0, 0])
  const exp = display(1.1, 0.6875, 1600, 1000, [0, 0, -0.005], wing); pick.push(exp.mesh)
  const strip = display(0.775, 0.17, 1500, 330, [0, 0, 0.008], fascia)
  const alarms = new Map<string, (on: boolean) => void>()
  ;[['leak', 'HEAT LEAK', 'a'], ['xray', 'X-RAY LOSS', 'a'], ['beta', 'BETA LIMIT', 'r'], ['wall', 'WALL LOAD', 'a'], ['out', 'PLASMA OUT', 'a'], ['lock', 'INTERLOCK', 'a'], ['hypo', 'HYPOTHETICAL', 'a'], ['net', 'NET POWER', 'g'], ['cold', 'COOLING LOST', 'r'], ['coil', 'COIL STRAIN', 'r'], ['melt', 'WALL MELT', 'r'], ['evac', 'EVACUATE', 'r']].forEach(([id, a, col], i) => {
    const x = 0.58 + (i % 4) * 0.17, y = 0.066 - (i >> 2) * 0.066, c = { r: '#ff4a36', a: '#ffb02e', g: '#5fe08f' }[col]!
    const face = (on: boolean): Draw => (g, w, h) => { g.fillStyle = on ? c : '#0d1113'; g.fillRect(0, 0, w, h); g.fillStyle = on ? '#0a0505' : '#7d8a90'; g.font = `700 50px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(a, w / 2, h / 2 + 2, w - 20) }
    const t = canvasTex(302, 104, face(false)); let was = false
    add(box(0.163, 0.061, 0.012, 0.004), M.black, [x, y, 0.005], fascia); const tileFace = add(new THREE.PlaneGeometry(0.151, 0.052), new THREE.MeshStandardMaterial({ map: t.t, emissiveMap: t.t, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.3 }), [x, y, 0.0115], fascia); tileFace.userData.act = 'ack'; pick.push(tileFace)
    alarms.set(id, (on) => { if (on !== was) { was = on; t.redraw(face(on)) } })
  })

  // desk
  const desk = new THREE.Group(); desk.position.set(0, 0.86, -0.17); desk.rotation.x = -Math.PI / 2 + 0.2; scene.add(desk) // local x right, y away, z up
  add(box(2.5, 0.68, 0.05, 0.014), M.body, [0, 0, -0.025], desk)
  add(box(2.54, 0.05, 0.07, 0.024), M.rubber, [0, -0.355, -0.02], desk)
  for (const x of [-0.835, 0, 0.835]) { add(box(0.81, 0.62, 0.006, 0.003), M.body, [x, 0.01, 0.001], desk); for (const sx of [-1, 1]) for (const sy of [-1, 1]) add(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 14), M.steel, [x + sx * 0.385, 0.01 + sy * 0.29, 0.005], desk, [Math.PI / 2, 0, 0]) }
  add(box(2.5, 0.8, 0.04), M.dark, [0, 0.45, 0.1])

  const buttons = new Map<string, { cap: THREE.Mesh; lit: (on: boolean) => void; z: number }>()
  const button = (id: string, text: string[], x: number, y: number, w: number, h: number, glow: number) => {
    add(box(w + 0.02, h + 0.02, 0.014, 0.004), M.black, [x, y, 0.007], desk)
    const hue = '#' + new THREE.Color(glow).getHexString()
    const paintKey = (on: boolean): Draw => (g, cw, ch) => { g.fillStyle = on ? hue : '#101315'; g.fillRect(0, 0, cw, ch); g.fillStyle = on ? '#0a0c0d' : '#cfd8dc'; g.textAlign = 'center'; g.textBaseline = 'middle'; const big = text.length > 1; g.font = `700 ${big ? 92 : 58}px ${FONT}`; g.fillText(text[0], cw / 2, big ? ch * 0.4 : ch / 2 + 2, cw - 24); if (big) { g.font = `600 46px ${FONT}`; g.fillText(text[1], cw / 2, ch * 0.78, cw - 14) } }
    const key = canvasTex(256, Math.round((256 * h) / w), paintKey(false))
    const mat = new THREE.MeshStandardMaterial({ color: 0x55585a, map: key.t, emissiveMap: key.t, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.35 })
    const side = new THREE.MeshPhysicalMaterial({ color: 0x15181a, roughness: 0.35, clearcoat: 0.4 })
    const cap = add(box(w, h, 0.024, 0.005), side, [x, y, 0.019], desk); cap.userData.live = true
    const top = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, h * 0.92), mat); top.position.z = 0.0123; cap.add(top)
    cap.userData.act = top.userData.act = id; pick.push(cap, top); buttons.set(id, { cap, lit: (on) => key.redraw(paintKey(on)), z: 0.019 })
  }
  ;[['1', 'MIDPLANE'], ['2', 'LONG AXIS'], ['3', 'EXHAUST'], ['4', 'PORT']].forEach(([n, s], i) => button('cam' + i, [n, s], -0.292 + i * 0.118, 0.215, 0.1, 0.085, 0xf4e6cc))
  button('cam4', ['ROV', 'ROBOT'], 0.26, 0.215, 0.15, 0.085, 0x9df0bd)
  label('CAMERA SELECT', 0.018, [-0.115, 0.282, 0.0045], desk)
  ;[['ions', 'IONS'], ['fog', 'GLOW'], ['energy', 'ION ENERGY'], ['lamp', 'ROBOT LAMP'], ['dock', 'ROBOT HOME']].forEach(([id, s], i) => button(id, [s], -0.272 + i * 0.136, 0.1, 0.116, 0.042, 0x9fd0ff))

  const makeStick = (x: number, name: string, sub: string, id: string): Stick => {
    add(new THREE.CylinderGeometry(0.072, 0.076, 0.012, 48), M.black, [x, -0.095, 0.006], desk, [Math.PI / 2, 0, 0])
    add(new THREE.TorusGeometry(0.064, 0.004, 10, 60), M.steel, [x, -0.095, 0.013], desk)
    const group = new THREE.Group(); group.userData.live = true; group.position.set(x, -0.095, 0.01); desk.add(group)
    for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(0.046 - i * 0.0075, 0.007, 10, 40), M.rubber, [0, 0, 0.006 + i * 0.007], group)
    add(new THREE.CylinderGeometry(0.0075, 0.009, 0.07, 20), M.steel, [0, 0, 0.05], group, [Math.PI / 2, 0, 0])
    const knob = add(new THREE.LatheGeometry([[0, 0], [0.013, 0.001], [0.017, 0.012], [0.0195, 0.03], [0.024, 0.044], [0.0245, 0.052], [0.021, 0.0585], [0, 0.056]].map(([a, b]) => new THREE.Vector2(a, b)), 40), M.rubber, [0, 0, 0.075], group, [Math.PI / 2, 0, 0])
    const grab = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 12), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); grab.rotation.x = Math.PI / 2; grab.position.z = 0.07; group.add(grab)
    knob.userData.act = grab.userData.act = id; pick.push(grab)
    label(name, 0.02, [x, -0.2, 0.0045], desk); label(sub, 0.014, [x, -0.224, 0.0045], desk, '#aeb5ae')
    return { group, x: 0, y: 0 }
  }
  const sticks = { fly: makeStick(-0.2, 'FLY', 'W A S D', 'fly'), look: makeStick(0.2, 'LOOK', 'ARROWS', 'look') }
  button('quick', ['START UP'], -0.695, -0.2, 0.16, 0.06, 0xffd27a); button('fire', ['FIRE'], -0.5, -0.2, 0.16, 0.06, 0xff6a4a)
  button('ack', ['ACK ALARMS'], 0.505, -0.2, 0.16, 0.06, 0xffd27a); button('test', ['LAMP TEST'], 0.7, -0.2, 0.16, 0.06, 0xcfe6ff); button('sound', ['SOUND'], 0.895, -0.2, 0.16, 0.06, 0x7fe3a8)
  button('auto', ['FULL AUTO'], -0.066, -0.208, 0.122, 0.05, 0x7fd4ff); button('clouds', ['CLOUDS'], 0.066, -0.208, 0.122, 0.05, 0x7fd4ff); button('refill', ['REFILL'], 1.15, -0.178, 0.13, 0.044, 0xffb46a)
  button('override', ['LIMITS OFF'], -1.0, -0.138, 0.2, 0.042, 0xff5a40); button('seal', ['HEAT LEAK OFF'], -1.0, -0.188, 0.2, 0.042, 0xff8a30); button('window', ['LOOK LEFT'], -1.0, -0.238, 0.2, 0.042, 0xff9cc4)
  button('up', ['UP'], 0, -0.055, 0.085, 0.045, 0xcfe6ff); button('down', ['DOWN'], 0, -0.135, 0.085, 0.045, 0xcfe6ff)

  // SCRAM, under its flip cover
  const haz = canvasTex(256, 256, (g) => { g.fillStyle = '#c99a1f'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#141414'; for (let i = -8; i < 9; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64 + 32, 0); g.lineTo(i * 64 + 288, 256); g.lineTo(i * 64 + 256, 256); g.fill() } }).t
  add(box(0.25, 0.25, 0.008, 0.003), new THREE.MeshStandardMaterial({ map: haz, roughness: 0.65 }), [0.94, 0.12, 0.006], desk).geometry = new THREE.BoxGeometry(0.25, 0.25, 0.008)
  add(new THREE.CylinderGeometry(0.078, 0.082, 0.03, 48), M.black, [0.94, 0.12, 0.02], desk, [Math.PI / 2, 0, 0])
  add(new THREE.LatheGeometry([[0, 0.04], [0.045, 0.037], [0.062, 0.028], [0.066, 0.014], [0.064, 0]].map(([a, b]) => new THREE.Vector2(a, b)), 60), new THREE.MeshPhysicalMaterial({ color: 0xb0120b, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.3, side: THREE.DoubleSide }), [0.94, 0.12, 0.034], desk, [Math.PI / 2, 0, 0])
  const cover = new THREE.Group(); cover.userData.live = true; cover.position.set(0.94, 0.22, 0.02); desk.add(cover)
  const lid = add(box(0.19, 0.19, 0.085, 0.012), new THREE.MeshPhysicalMaterial({ color: 0xff8a7a, transparent: true, opacity: 0.2, roughness: 0.08, depthWrite: false }), [0, -0.1, 0.035], cover); lid.castShadow = false
  const mush = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.09, 20), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); mush.rotation.x = Math.PI / 2; mush.position.set(0.94, 0.12, 0.05); desk.add(mush)
  lid.userData.act = 'cover'; mush.userData.act = 'scram'; pick.push(lid, mush)
  add(new THREE.CylinderGeometry(0.007, 0.007, 0.2, 14), M.steel, [0.94, 0.22, 0.02], desk, [0, 0, Math.PI / 2])
  label('SCRAM', 0.036, [0.94, -0.045, 0.0045], desk, '#ff7a68')
  const ghost = (geo: THREE.BufferGeometry, p: number[], id: string, rx = 0) => { const o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); o.position.set(p[0], p[1], p[2]); o.rotation.x = rx; o.userData.act = id; desk.add(o); pick.push(o) }
  const knobs = new Map<string, (dial: number, text: string, tone?: string) => void>()
  ;[['B', 'FIELD'], ['radius', 'RADIUS'], ['heat', 'HEATING'], ['turbulence', 'TURBULENCE']].forEach(([id, n], i) => {
    const x = -1.195 + i * 0.106, y = 0.17
    for (let j = 0; j < 11; j++) { const a = ((-60 + j * 30) * Math.PI) / 180; add(new THREE.BoxGeometry(0.0022, j % 5 ? 0.007 : 0.012, 0.001), M.white, [x + 0.045 * Math.cos(a), y + 0.045 * Math.sin(a), 0.0045], desk, [0, 0, a + Math.PI / 2]) }
    const g = new THREE.Group(); g.userData.live = true; g.position.set(x, y, 0.004); desk.add(g)
    const k = new THREE.Shape(); for (let j = 0; j <= 96; j++) { const a = (j / 96) * 6.2832, q = 0.032 + 0.0014 * Math.cos(a * 16); j ? k.lineTo(q * Math.cos(a), q * Math.sin(a)) : k.moveTo(q, 0) }
    add(new THREE.ExtrudeGeometry(k, { depth: 0.026, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 3 }), M.rubber, [0, 0, 0], g)
    add(new THREE.CylinderGeometry(0.022, 0.023, 0.005, 40), M.steel, [0, 0, 0.03], g, [Math.PI / 2, 0, 0])
    add(new THREE.BoxGeometry(0.02, 0.0045, 0.002), new THREE.MeshBasicMaterial({ color: 0xffffff }), [0.022, 0, 0.0335], g)
    const lcd = canvasTex(260, 72, () => {}); add(box(0.1, 0.034, 0.008, 0.003), M.black, [x, 0.258, 0.005], desk)
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.095, 0.0264), new THREE.MeshBasicMaterial({ map: lcd.t, toneMapped: false })); face.position.set(x, 0.258, 0.0095); desk.add(face)
    label(n, 0.0155, [x, 0.103, 0.0045], desk); ghost(new THREE.CylinderGeometry(0.052, 0.052, 0.06, 16), [x, y, 0.03], 'knob:' + id, Math.PI / 2)
    let shown = ''
    knobs.set(id, (dial, text, tone = '#8fd0ff') => { g.rotation.z = ((240 - 300 * dial) * Math.PI) / 180; if (text + tone !== shown) { shown = text + tone; lcd.redraw((c, w, h) => { c.fillStyle = '#05080a'; c.fillRect(0, 0, w, h); c.fillStyle = tone; c.font = `600 50px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 3, w - 14) }) } })
  })
  const switches = new Map<string, (on: boolean) => void>()
  ;['pumps', 'cryo', 'bank', 'gas', 'heaters'].forEach((id, i) => {
    const x = -1.2 + i * 0.084, y = -0.04
    add(box(0.05, 0.085, 0.01, 0.003), M.black, [x, y, 0.006], desk); add(new THREE.CylinderGeometry(0.011, 0.012, 0.012, 24), M.steel, [x, y, 0.015], desk, [Math.PI / 2, 0, 0])
    const g = new THREE.Group(); g.userData.live = true; g.position.set(x, y, 0.016); g.rotation.x = 0.5; desk.add(g)
    add(new THREE.CylinderGeometry(0.0068, 0.0042, 0.046, 16), M.steel, [0, 0, 0.023], g, [Math.PI / 2, 0, 0])
    const lamp = new THREE.MeshStandardMaterial({ color: 0x0f2416, emissive: 0x46ff86, emissiveIntensity: 0, roughness: 0.25 }); add(new THREE.SphereGeometry(0.0085, 16, 10), lamp, [x, y + 0.058, 0.006], desk)
    label(id.toUpperCase(), 0.0165, [x, y - 0.062, 0.0045], desk); ghost(new THREE.BoxGeometry(0.08, 0.13, 0.07), [x, y, 0.035], 'sw:' + id)
    switches.set(id, (on) => { g.rotation.x = on ? -0.5 : 0.5; lamp.emissiveIntensity = on ? 1.6 : 0 })
  })
  for (const x of [-0.6, 0.6]) add(box(0.16, 0.02, 0.05, 0.006), M.steel, [x, 0.1, 0.02], desk) // tablet stands
  const tabs = [display(0.35, 0.236, 1020, 690, [-0.6, 0.03, 0.055], desk, 0.42), display(0.35, 0.236, 1020, 690, [0.6, 0.03, 0.055], desk, 0.42)]
  // the reactor window: a full-size round port in the wall to the operator's left
  const WIN = { x: -2.05, y: 1.52, z: 0.12, r: 0.83 }
  const hole = new THREE.Shape([new THREE.Vector2(-3, -1.6), new THREE.Vector2(2.2, -1.6), new THREE.Vector2(2.2, 2.6), new THREE.Vector2(-3, 2.6)]); hole.holes.push(new THREE.Path().absarc(0, 0, WIN.r + 0.02, 0, Math.PI * 2, true))
  const side = new THREE.Group(); side.position.set(WIN.x, WIN.y, WIN.z); side.rotation.y = Math.PI / 2; scene.add(side) // local z points into the room
  add(new THREE.ExtrudeGeometry(hole, { depth: 0.05, bevelEnabled: false, curveSegments: 100 }), paint(0x2a3034, 0.85, 0.2), [0, 0, -0.06], side)
  const lathe = (pts: number[][]) => new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), 160).rotateX(Math.PI / 2)
  const flangeMat = paint(0x8d9499, 0.42, 0.95); flangeMat.side = THREE.DoubleSide
  const R0 = WIN.r
  add(lathe([[R0, -0.3], [R0, 0.05], [R0 + 0.012, 0.062], [R0 + 0.03, 0.062], [R0 + 0.036, 0.09], [R0 + 0.05, 0.1], [R0 + 0.21, 0.1], [R0 + 0.225, 0.085], [R0 + 0.225, -0.02]]), flangeMat, [0, 0, 0], side)
  add(lathe([[R0 + 0.001, -0.1], [R0 - 0.018, -0.1], [R0 - 0.018, -0.07], [R0 + 0.001, -0.07]]), M.rubber, [0, 0, 0], side)
  for (let i = 0; i < 28; i++) { const a = ((i + 0.5) / 28) * 6.2832, q = R0 + 0.13, c = Math.cos(a) * q, d = Math.sin(a) * q; add(new THREE.CylinderGeometry(0.034, 0.034, 0.008, 28), M.steel, [c, d, 0.104], side, [Math.PI / 2, 0, 0]); add(new THREE.CylinderGeometry(0.026, 0.026, 0.028, 6), M.steel, [c, d, 0.12], side, [Math.PI / 2, a * 3, 0]); add(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 16), M.steel, [c, d, 0.125], side, [Math.PI / 2, 0, 0]) }
  const paneMat = new THREE.ShaderMaterial({ uniforms: { view: { value: blank }, uRes: { value: new THREE.Vector2(1, 1) }, uGlow: { value: new THREE.Color(0, 0, 0) }, uCrack: { value: 0 }, uHole: { value: 0 }, uSmoke: { value: 0 }, uHot: { value: 0 }, uTime: { value: 0 } }, vertexShader: SCREEN_V, fragmentShader: `uniform sampler2D view;uniform vec2 uRes;uniform vec3 uGlow;uniform float uCrack,uHole,uSmoke,uHot,uTime;varying vec2 vUv;varying vec3 vW,vN;
    float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float scratch(vec2 p){float s=0.;for(int i=0;i<9;i++){float f=float(i);float a=h(vec2(f,3.))*6.28;vec2 c=vec2(h(vec2(f,1.)),h(vec2(f,2.)))*1.4-.7,d=vec2(cos(a),sin(a)),q=p-c;float t=clamp(dot(q,d),-.18,.18)*step(.0,1.);s+=smoothstep(.0016,0.,length(q-d*t))*(.3+.7*h(vec2(f,5.)));}return s;}
    // cracks spreading from one hit: a web of cells in angle and distance
    float web(vec2 c,out float id){vec2 q=c-vec2(.25,-.12);float r=length(q);vec2 p=vec2((atan(q.y,q.x)/6.2832+.5)*13.,log(r+.06)*2.4+9.);vec2 g=floor(p),f=p-g;float a=9.,b=9.;id=0.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 o=vec2(float(x),float(y)),k=vec2(mod(g.x+o.x,13.),g.y+o.y),d=o+vec2(h(k),h(k+7.7))-f;float l=dot(d,d);if(l<a){b=a;a=l;id=h(k+3.1)+.55*k.y-3.6;}else if(l<b)b=l;}return smoothstep(.055,0.,sqrt(b)-sqrt(a));}
    void main(){
      vec2 c=(vUv-.5)*2.;float r=length(c);vec2 e=c/max(r,1e-3);
      float bev=smoothstep(.93,1.,r);vec2 uv=gl_FragCoord.xy/uRes;
      vec2 off=-e*(bev*.03+.004*r*r);vec3 v;                     // thick glass bends light most at its rim
      v.r=texture2D(view,uv+off*.97).r;v.g=texture2D(view,uv+off).g;v.b=texture2D(view,uv+off*1.03).b;
      v*=vec3(.95,.965,.80)*(1.-.45*bev);                        // lead glass is faintly yellow
      vec3 V=normalize(cameraPosition-vW),N=normalize(vN),R=reflect(-V,N);float fr=.03+.5*pow(1.-max(dot(N,V),0.),4.);
      float strip=smoothstep(.05,0.,abs(R.y-.5))*smoothstep(.75,.2,abs(R.z+.35))+.6*smoothstep(.04,0.,abs(R.y-.58))*smoothstep(.7,.2,abs(R.z+.3));
      v+=fr*(vec3(.8,.88,1.)*strip*1.6+vec3(.03,.035,.045));
      v+=scratch(c)*(uGlow*.22+.03);
      float s=.5+.25*sin(uTime*.7+c.x*3.+2.*sin(c.y*2.+uTime*.4))+.25*sin(uTime*1.1-c.y*4.+c.x*2.);
      vec3 smoke=mix(vec3(.30,.33,.35)*(.5+.6*s),mix(vec3(.04,.035,.03),vec3(.6,.18,.05),smoothstep(.3,-1.,c.y)*(.45+.55*s)),uHot);
      v=mix(v,smoke,uSmoke*(.7+.2*s));
      if(uCrack>0.){float id,w=web(c,id);float far=length(c-vec2(.25,-.12));w*=smoothstep(uCrack*2.1,uCrack*2.1-.25,far);v+=w*min(1.,.45+uCrack)*vec3(.62,.66,.64);v*=1.-.5*w*step(.5,fract(id*7.));float gone=uHole*step(id,1.15);v=mix(v,smoke*1.1,gone);v+=uHole*(1.-step(id,1.15))*vec3(.03,.04,.035);}
      gl_FragColor=vec4(v,1.);}` })
  const pane = new THREE.Mesh(new THREE.CircleGeometry(R0, 128), paneMat); pane.position.z = -0.07; side.add(pane); pick.push(pane)
  // a faint reflection of somebody who is not there
  const gc = document.createElement('canvas'); gc.width = 256; gc.height = 512; { const g = gc.getContext('2d')!; g.filter = 'blur(7px)'; g.fillStyle = '#aebcc4'; g.beginPath(); g.ellipse(128, 104, 38, 52, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(108, 150); g.quadraticCurveTo(34, 178, 30, 260); g.lineTo(26, 512); g.lineTo(230, 512); g.lineTo(226, 260); g.quadraticCurveTo(222, 178, 148, 150); g.fill(); g.fillStyle = '#20282c'; g.beginPath(); g.moveTo(112, 168); g.lineTo(144, 168); g.lineTo(132, 330); g.lineTo(124, 330); g.fill(); g.fillRect(106, 92, 15, 7); g.fillRect(136, 92, 15, 7) }
  const spook = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, opacity: 0, depthWrite: false })); spook.position.set(0.42, -0.24, -0.05); spook.visible = false; side.add(spook)
  const spill = new THREE.SpotLight(0xff5a9a, 0, 6, 1.25, 0.6, 1.6); spill.position.set(WIN.x - 0.25, WIN.y, WIN.z); spill.target.position.set(0.6, 0.7, -0.1); scene.add(spill, spill.target)
  const flood = new THREE.SpotLight(0xdfeaff, 7, 5, 0.75, 0.9, 1.8); flood.position.set(-0.4, 2.9, 0.9); flood.target.position.set(WIN.x, WIN.y + 0.1, WIN.z); scene.add(flood, flood.target)
  const led = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.004, 0.004), new THREE.MeshBasicMaterial({ color: 0x9fcfff })); led.position.set(0, 0.338, 0.004); desk.add(led)
  for (const x of [-0.95, 0, 0.95]) { const l = new THREE.PointLight(0x9fcfff, 0.16, 1.6, 1.8); extra.push(l); l.position.set(x, 1.17, -0.8); scene.add(l) }
  // light: one warm desk lamp overhead, the glow of the screens, a cool rim from the hall
  const key = new THREE.SpotLight(0xffdcb0, 17, 6, 0.62, 0.75, 2); key.position.set(-0.55, 2.75, 0.55); key.target.position.set(0, 0.9, -0.3); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.004; key.shadow.camera.near = 0.5; key.shadow.camera.far = 5; key.shadow.radius = 4; scene.add(key, key.target)
  const glow = new THREE.PointLight(0xff5a9a, 0.75, 4, 1.6); glow.position.set(0, 1.42, -0.55); scene.add(glow)
  for (const s of [-1, 1]) { const l = new THREE.PointLight(0xff8ab8, 0.14, 2.5, 1.8); extra.push(l); l.position.set(s * 0.92, 1.5, -0.6); scene.add(l) }
  const rim = new THREE.PointLight(0x7fa8ff, 5, 7, 1.8); rim.position.set(2.6, 2.6, -1.1); scene.add(rim)
  for (const d of tabs) pick.push(d.mesh)
  // the live picture on the robot tablet
  const rovMat = new THREE.ShaderMaterial({ vertexShader: SCREEN_V, fragmentShader: SCREEN_F, uniforms: { feed: { value: blank }, over: { value: blank }, uTime: { value: 0 }, uBreak: { value: 0 }, uNoise: { value: 0.04 }, uLines: { value: 260 }, uDim: { value: 1 } } })
  const rov = new THREE.Mesh(new THREE.PlaneGeometry((0.35 * VIDEO.w) / 1020, (0.236 * VIDEO.h) / 690), rovMat); rov.position.set(0.35 * ((VIDEO.x + VIDEO.w / 2) / 1020 - 0.5), 0.236 * (0.5 - (VIDEO.y + VIDEO.h / 2) / 690), 0.0012); tabs[1].mesh.add(rov)
  // warning beacons, and dust hanging in the lamplight
  const beacon = new THREE.PointLight(0xff1a0c, 0, 9, 1.3); beacon.position.set(0, 2.5, 0.1); scene.add(beacon)
  const domes = [-1.32, 1.32].map((x) => { const m = new THREE.MeshStandardMaterial({ color: 0x3a0604, emissive: 0xff2010, emissiveIntensity: 0, roughness: 0.25 }), o = new THREE.Mesh(new THREE.SphereGeometry(0.055, 24, 12, 0, 6.3, 0, 1.6), m); o.userData.live = true; o.scale.y = 1.5; o.position.set(x, 2.2, -1.2); add(new THREE.CylinderGeometry(0.066, 0.072, 0.035, 24), M.black, [x, 2.185, -1.2]); add(box(0.03, 0.03, 0.5), M.dark, [x, 2.165, -1.45]); scene.add(o); return m })
  const spots = new Float32Array(150 * 3).map((_, i) => (i % 3 === 0 ? (rand() - 0.5) * 2.6 : i % 3 === 1 ? 0.95 + rand() * 1.5 : -0.8 + rand() * 1.1))
  const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(spots, 3)), new THREE.PointsMaterial({ color: 0xffe6c4, size: 0.0035, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(dust)
  // zoom targets: invisible plates over each part of the panel
  const plate = (w: number, h: number, p: number[], parent: THREE.Object3D) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial()); o.position.set(p[0], p[1], p[2]); o.visible = false; o.userData.section = true; parent.add(o); return o }
  const sections: Record<string, THREE.Mesh> = { reactor: main.mesh, data: exp.mesh, setup: tabs[0].mesh, robot: tabs[1].mesh, strip: strip.mesh, knobs: plate(0.45, 0.2, [-1.036, 0.186, 0.03], desk), switches: plate(0.44, 0.23, [-1.032, -0.075, 0.03], desk),
    keys: plate(0.42, 0.12, [-0.597, -0.2, 0.03], desk), gauges: plate(0.8, 0.2, [-0.86, 0, 0.02], fascia), dial0: plate(0.18, 0.19, [-1.13, 0.005, 0.025], fascia), dial1: plate(0.18, 0.19, [-0.95, 0.005, 0.025], fascia), dial2: plate(0.18, 0.19, [-0.77, 0.005, 0.025], fascia), dial3: plate(0.18, 0.19, [-0.59, 0.005, 0.025], fascia), alarms: plate(0.7, 0.2, [0.835, 0, 0.02], fascia), fly: plate(0.74, 0.55, [0, 0.01, 0.03], desk), ack: plate(0.6, 0.12, [0.7, -0.2, 0.03], desk), scram: plate(0.34, 0.34, [0.95, 0.1, 0.03], desk) }
  // everything that never moves and shares a paint is joined into one piece, which cuts hundreds of draw calls
  scene.updateMatrixWorld(true)
  const groups = new Map<string, THREE.Mesh[]>(), moves = (o: THREE.Object3D | null): boolean => !!o && (!!o.userData.live || moves(o.parent))
  scene.traverse((o) => { if (o instanceof THREE.Mesh && o.visible && !pick.includes(o) && !Array.isArray(o.material) && !o.material.transparent && !(o.material instanceof THREE.ShaderMaterial) && !moves(o)) { const k = `${o.material.uuid} ${!!o.geometry.index} ${o.castShadow}`; groups.set(k, [...(groups.get(k) ?? []), o]) } })
  for (const list of groups.values()) if (list.length > 1) {
    const geo = mergeGeometries(list.map((o) => { const g = o.geometry.clone().applyMatrix4(o.matrixWorld); for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a); return g }))
    if (!geo) continue
    const m = new THREE.Mesh(geo, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = true; scene.add(m); for (const o of list) { o.geometry.dispose(); if (o.children.length) o.visible = false; else o.removeFromParent() }
  }
  return { scene, desk, main, small, strip, exp, tabs, needles, alarms, knobs, switches, cover, pane, paneMat, spill, WIN, pick, buttons, sticks, glow, sections, extra, rov, spook, beacon, domes, dust, lamps: { key, rim, flood } }
}
