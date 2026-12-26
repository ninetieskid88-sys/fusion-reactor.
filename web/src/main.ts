import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { PLASMA, buildReactor } from './view/reactor'
import { FINAL_F } from './view/glsl'
import { COUNT, IonLayer } from './view/ionLayer'
import { drawStrip, IonStats, RobotTablet, ShotTablet } from './console/displays'
import { Plant, dotWeight, fromDial, showKnob, slowed, time, toDial, type Alarm, type Knob, type Switch } from './console/plant'
import { Party } from './console/party'
import { Robot } from './console/robot'
import { buildRoom, canvasTex } from './console/room'
import { ExperimentMonitor } from './console/experiment'
import { Archive, ionsAt, type View } from './console/recorder'
import { Research } from './research/feed'
import './style.css'

const q = new URLSearchParams(location.search), still = q.has('still'), blind = q.has('blind') // blind = run everything but the drawing, for tests
const canvas = document.querySelector('canvas')!, status = document.getElementById('status')!
let renderer: THREE.WebGLRenderer
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }) }
catch (e) { status.className = 'fail'; status.textContent = 'This browser has 3D graphics (WebGL) turned off, so the control room cannot be drawn.'; throw e }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
const { scene, uniforms, robot: model, headlamp } = buildReactor()
const ions = new IonLayer(); scene.add(ions.group)
const room = buildRoom(renderer), robot = new Robot(), archive = new Archive(() => refresh(), !still), plant = new Plant(archive), monitor = new ExperimentMonitor(), research = new Research(() => refresh(), !still && !blind), party = new Party(), stats = new IonStats(), left = new ShotTablet(), right = new RobotTablet()
plant.records = () => research.records; plant.onwin = (big) => { party.start(big); status.textContent = `${plant.win!.title}. ${plant.win!.sub}` }; room.scene.add(party.group)
renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true

// ---- cameras inside the machine. The last one rides on the robot.
const ASPECT = 1.6, ROV = 4
const CAMS = [
  { name: 'MIDPLANE', p: [0, 0.1, 0.93], t: [0, -0.02, 0], fov: 96 },
  { name: 'LONG AXIS', p: [-1.42, 0.4, 0.74], t: [0.22, -0.1, -0.22], fov: 86 },
  { name: 'EXHAUST', p: [2.95, 0.62, 0.5], t: [4.3, -0.12, -0.22], fov: 82 },
  { name: 'PORT', p: [0.3, 0.13, 2.42], t: [0, 0, 0.9], fov: 52 },
  { name: 'ROBOT', p: [0, 0, 0], t: [0, 0, -1], fov: 84 },
].map((c) => { const cam = new THREE.PerspectiveCamera(c.fov, ASPECT, 0.012, 30); cam.position.fromArray(c.p); cam.lookAt(...(c.t as [number, number, number])); return { ...c, cam } })
const finalMat = (aspect: number, barrel: number) => new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAspect: { value: aspect }, uBarrel: { value: barrel } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: FINAL_F, toneMapped: false })
function pipeline(aspect: number, barrel: number) {
  const c = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })); c.renderToScreen = false; c.setPixelRatio(1)
  const pass = new RenderPass(scene, CAMS[0].cam), final = new ShaderPass(finalMat(aspect, barrel))
  c.addPass(pass); c.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.24, 0.65, 0.95)); c.addPass(final)
  return { c, pass, final }
}
const feed = pipeline(ASPECT, 0.12), pane = pipeline(1, 0)
const hdr = new THREE.WebGLRenderTarget(400, 250, { type: THREE.HalfFloatType, samples: 4 })
const thumbQuad = new FullScreenQuad(finalMat(ASPECT, 0.12)), thumbs = CAMS.slice(0, 4).map(() => new THREE.WebGLRenderTarget(400, 250))

let active = Math.min(+(q.get('cam') ?? 1) - 1, ROV), breakUp = 0, detail = 1, lean = 0, leanGoal = 0, turn = 0, turnGoal = 0, coverOpen = false, lampTest = 0
let glowOn = true, level = 0, view: View = archive.view(0), shaped = -1
const steps = { main: +(q.get('steps') ?? 80), thumb: 44 }
function lens(cam: THREE.PerspectiveCamera, px: number, march: number) { cam.updateMatrixWorld(); uniforms.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); ions.uniforms.uPx.value = px; uniforms.uSteps.value = march }
function aim(i: number, px: number, march: number) {
  const { cam } = CAMS[i]
  if (i === ROV) { cam.position.copy(robot.pos); cam.quaternion.copy(robot.quat); cam.translateZ(-0.045) }
  lens(cam, px, march); model.visible = i !== ROV; return cam
}
function drawMain() { feed.pass.camera = aim(active, feed.c.renderTarget1.height, steps.main); feed.c.render(); room.main.mat.uniforms.feed.value = feed.c.readBuffer.texture }
function drawThumb(i: number) {
  const cam = aim(i, 250, steps.thumb); renderer.setRenderTarget(hdr); renderer.clear(); renderer.render(scene, cam)
  const m = thumbQuad.material as THREE.ShaderMaterial; m.uniforms.tDiffuse.value = hdr.texture; m.uniforms.uTime.value = uniforms.uTime.value
  renderer.setRenderTarget(thumbs[i]); thumbQuad.render(renderer); renderer.setRenderTarget(null)
}
// The window: the operator's own eyes, moved into the reactor's space, so the view has real depth.
const GLASS = 0.58, outside = new THREE.PerspectiveCamera(), toReactor = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2)
function drawWindow() {
  const w = room.WIN, p = eye.position
  outside.position.set(-(p.z - w.z), p.y - w.y, p.x - w.x + GLASS); outside.quaternion.copy(toReactor).multiply(eye.quaternion)
  outside.projectionMatrix.copy(eye.projectionMatrix); outside.projectionMatrixInverse.copy(eye.projectionMatrixInverse)
  lens(outside, pane.c.renderTarget1.height, steps.main); model.visible = true; uniforms.uClip.value = GLASS - 0.02
  pane.pass.camera = outside; pane.c.render(); uniforms.uClip.value = 99; room.paneMat.uniforms.view.value = pane.c.readBuffer.texture
}

// ---- on-screen text, burned into the picture like a real CCTV system
const FONT = '"DejaVu Sans Mono",Menlo,Consolas,monospace'
const text = (g: CanvasRenderingContext2D, s: string, x: number, y: number, align: CanvasTextAlign = 'left', c = '#f2f4ee') => { g.textAlign = align; g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y) }
room.small.forEach((s, i) => { s.mat.uniforms.feed.value = thumbs[i].texture; s.mat.uniforms.over.value = canvasTex(500, 312, (g) => { g.font = `700 27px ${FONT}`; text(g, `CAM ${i + 1}  ${CAMS[i].name}`, 22, 44) }).t })
const osd = canvasTex(1280, 800, () => {}); room.main.mat.uniforms.over.value = osd.t
const two = (n: number) => String(n).padStart(2, '0')
function drawOsd() {
  osd.redraw((g, w, h) => {
    const d = new Date(), s = view.shot, r = view.r; g.font = `700 30px ${FONT}`
    text(g, active === ROV ? 'ROV  INSPECTION ROBOT' : `CAM ${active + 1}  ${CAMS[active].name}`, 46, 68)
    text(g, still ? '00:00:00' : `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`, w - 46, 68, 'right')
    g.font = `700 22px ${FONT}`
    if (view.plasma && s && r) {
      text(g, `${view.live ? 'LIVE MODEL' : 'REPLAY'}  SHOT ${s.id}  T+ ${time(r.t).join(' ')}  ${view.live ? slowed(r.slow) : archive.playing ? archive.speed + 'x' : 'paused'}`, w - 46, h - 76, 'right')
      text(g, stats.slow ? `ION CLOCK  ${slowed(stats.slow)}` : 'ION CLOCK  measuring', w - 46, h - 44, 'right')
      if (glowOn) text(g, 'GLOW: ARTWORK', 46, h - 44)
      if (ions.uniforms.uEnergy.value) { const gr = g.createLinearGradient(46, 0, 326, 0); gr.addColorStop(0, '#ff6a2a'); gr.addColorStop(0.35, '#fff0c8'); gr.addColorStop(1, '#62a8ff'); g.fillStyle = gr; g.fillRect(46, 92, 280, 14); text(g, '0', 46, 134); text(g, `${(ions.set.keV * 4.06).toPrecision(3)} keV`, 326, 134, 'right') }
    } else text(g, 'NO PLASMA', w - 46, h - 44, 'right')
    if (active === ROV) {
      const { plasma, wall } = robot.gaps()
      if (ions.on) text(g, `PLASMA ${plasma.toFixed(1)} cm`, 46, h - 110); text(g, `WALL   ${wall.toFixed(1)} cm`, 46, h - 78)
      g.strokeStyle = 'rgba(242,244,238,.75)'; g.lineWidth = 2.5; g.beginPath()
      for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { g.moveTo(w / 2 + x * 16, h / 2 + y * 16); g.lineTo(w / 2 + x * 44, h / 2 + y * 44) } g.stroke()
    }
  })
}
function drawDesk() {
  const t = uniforms.uTime.value; stats.update(ions, t)
  room.strip.redraw((g, w, h) => drawStrip(g, w, h, plant, view))
  room.tabs[0].redraw((g, w, h) => left.draw(g, w, h, plant, view)); room.tabs[1].redraw((g, w, h) => right.draw(g, w, h, robot, active, ions, stats, dotWeight(view.shot?.p ?? plant.set, COUNT)))
  room.exp.redraw((g, w, h) => monitor.draw(g, w, h, archive, view, plant, research))
  for (const [id, set] of room.alarms) { const a = plant.lit.get(id as Alarm); set(lampTest > 0 || a === 'seen' || (a === 'new' && (still || t % 0.8 < 0.5))) } // about one flash a second
  for (const [id, set] of room.switches) set(plant.sw[id as Switch])
  room.buttons.get('fire')!.lit(!plant.next && !plant.running)
}
function drawDials() { // needles follow every frame
  const r = view.plasma ? view.r?.now : undefined
  room.needles['TEMPERATURE'](r?.T ?? 0); room.needles['MAGNETIC FIELD'](view.live ? plant.field : view.r?.field ?? 0); room.needles['HOLD TIME'](r?.tau ?? 0); room.needles['HEATING'](r?.heat ?? 0)
  for (const [id, set] of room.knobs) { const k = id as Knob, v = plant.set[k]; set(toDial(k, v), showKnob(k, v)) }
}

// ---- the plasma in the 3D view follows the shot
plant.onstart = () => { left.tab = left.tab === 0 ? 1 : left.tab; status.textContent = `Shot ${archive.live!.id} fired` }
plant.onend = (s) => { left.tab = 2; status.textContent = `Shot over: ${s.verdict}` }
function follow(dt: number, now: number) {
  archive.step(dt); view = archive.view(plant.clock)
  const { shot: s, r } = view
  if (s && s.id !== shaped) { shaped = s.id; PLASMA.half = Math.min(4.2, (PLASMA.radius * s.p.length) / (2 * s.p.radius)); uniforms.uPlasma.value.set(PLASMA.radius, PLASMA.half); robot.cm = (s.p.radius * 100) / PLASMA.radius }
  const goal = view.plasma && s && r ? 0.3 + 0.7 * Math.min(1, r.now.T / s.p.T0) ** 0.4 : 0; level += (goal - level) * (1 - Math.exp(-dt * (goal > level ? 9 : 3.5)))
  if (s) uniforms.uTurb.value = Math.min(s.p.turbulence, 2)
  ions.follow(view.plasma && s ? ionsAt(s, view.w) : null, now); uniforms.uFog.value = glowOn ? 0.4 * level : 0
}

// ---- controls
const lit = (id: string, on: boolean) => room.buttons.get(id)!.lit(on)
function refresh() {
  for (let i = 0; i < 5; i++) lit('cam' + i, i === active)
  room.small.forEach((s, i) => (s.tally!.emissiveIntensity = i === active ? 3 : 0))
  lit('ions', ions.wanted); lit('fog', glowOn); lit('energy', ions.uniforms.uEnergy.value > 0); lit('lamp', robot.lamp); lit('window', turnGoal > 0); lit('sound', !party.muted)
  drawOsd(); drawDesk()
}
const held = new Set<string>(), pressed = new Map<string, number>()
function act(id: string) {
  pressed.set(id, 0.14)
  if (id.startsWith('cam')) { const i = +id[3]; if (i !== active) { active = i; breakUp = 1; status.textContent = `Now showing ${CAMS[i].name.toLowerCase()} camera` } }
  if (id.startsWith('exp:')) monitor.press(id.slice(4), archive, plant, research)
  if (id.startsWith('sw:')) plant.toggle(id.slice(3) as Switch)
  switch (id) {
    case 'ions': ions.wanted = !ions.wanted; ions.show(ions.on); break
    case 'fog': glowOn = !glowOn; break
    case 'energy': ions.uniforms.uEnergy.value = ions.uniforms.uEnergy.value ? 0 : 1; ions.wanted = true; ions.show(ions.on); break
    case 'lamp': robot.lamp = !robot.lamp; break
    case 'dock': robot.dock(); break
    case 'quick': plant.quickStart(); break
    case 'fire': plant.fire(); break
    case 'ack': plant.ack(); break
    case 'test': lampTest = 1.5; break
    case 'sound': party.muted = !party.muted; break
    case 'window': turnGoal = turnGoal ? 0 : 1; leanGoal = 0; break
    case 'cover': coverOpen = !coverOpen; break
    case 'scram': if (coverOpen) plant.scram(); else coverOpen = true; break
    case 'scramnow': coverOpen = true; plant.scram(); break
  }
  refresh()
}
document.querySelectorAll<HTMLElement>('[data-act]').forEach((b) => b.addEventListener('click', () => act(b.dataset.act!)))
const KEYS: Record<string, string> = { Digit1: 'cam0', Digit2: 'cam1', Digit3: 'cam2', Digit4: 'cam3', Digit5: 'cam4', KeyI: 'ions', KeyG: 'fog', KeyE: 'energy', KeyL: 'lamp', KeyH: 'dock', KeyQ: 'window', KeyU: 'quick', Enter: 'fire', KeyK: 'ack', KeyX: 'scramnow', Space: 'exp:play', Period: 'exp:nextframe', Comma: 'exp:prevframe', BracketRight: 'exp:forward', BracketLeft: 'exp:rewind' }
const FLY = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyF', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space'))) return
  if (e.code === 'Space') e.preventDefault()
  if (KEYS[e.code] && !e.repeat) act(KEYS[e.code])
  if (e.code === 'Escape') { leanGoal = 0; turnGoal = 0; refresh() }
  if (e.code === 'KeyZ') { if (lean < 0.02) focus = room.main.mesh; leanGoal = leanGoal ? 0 : 1 }
  if (FLY.includes(e.code)) { held.add(e.code); e.preventDefault(); if (active !== ROV) act('cam4') }
})
addEventListener('keyup', (e) => held.delete(e.code)); addEventListener('blur', () => held.clear())

const eye = new THREE.PerspectiveCamera(50, 1, 0.05, 20), ray = new THREE.Raycaster(), head = new THREE.Vector2(), headNow = new THREE.Vector2()
let focus: THREE.Mesh = room.main.mesh
const hitAll = (e: { clientX: number; clientY: number }) => { ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), eye); return ray.intersectObjects(room.pick, false)[0] }
type Grab = { id: string; x: number; y: number; moved: boolean; from: number }
const grabs = new Map<number, Grab>()
canvas.addEventListener('pointerdown', (e) => {
  const h = hitAll(e), o = h?.object as THREE.Mesh | undefined
  const grab = (id: string, from = 0) => { canvas.setPointerCapture(e.pointerId); grabs.set(e.pointerId, { id, x: e.clientX, y: e.clientY, moved: false, from }) }
  if (leanGoal && o !== focus) { leanGoal = 0; return }
  if (!o) { grab('head', turnGoal); return }
  const pad = room.tabs.findIndex((d) => d.mesh === o)
  if (pad >= 0) { // the first tap leans in, further taps work the screen
    if (!leanGoal) { focus = o; leanGoal = 1; return }
    const u = h!.uv!.x, v = 1 - h!.uv!.y, { pw, ph } = room.tabs[pad]
    if (pad === 0) left.tap(u, v, pw, ph, plant); else { const c = right.tap(u, v, pw, ph); if (c >= 0) act('cam' + c) }
    drawDesk(); return
  }
  if (o === room.exp.mesh) {
    if (!leanGoal) { focus = o; leanGoal = 1; return }
    const what = monitor.at(h!.uv!.x, 1 - h!.uv!.y, room.exp.pw, room.exp.ph)
    if (what?.startsWith('open:')) { grab(what); return }
    if (what === 'scrub') { grab('scrub'); monitor.scrub(h!.uv!.x, room.exp.pw, archive) } else if (what) act('exp:' + what); else grab('back')
    drawDesk(); return
  }
  let id = o.userData.act as string | undefined
  if (o === room.main.mesh) id = 'screen'
  if (o === room.pane) id = 'head'
  const s = room.small.findIndex((k) => k.mesh === o); if (s >= 0) id = 'cam' + s
  if (!id) return
  grab(id, id.startsWith('knob:') ? toDial(id.slice(5) as Knob, plant.set[id.slice(5) as Knob]) : turnGoal)
  if (['fly', 'look', 'up', 'down'].includes(id)) { if (active !== ROV) act('cam4') } else if (id !== 'screen' && id !== 'head' && !id.startsWith('knob:')) act(id)
})
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') head.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2)
  const g = grabs.get(e.pointerId)
  if (!g) { if (e.pointerType === 'mouse') { const o = hitAll(e)?.object; canvas.style.cursor = o?.userData.act?.startsWith?.('knob:') ? 'ns-resize' : o ? 'pointer' : 'grab' } return }
  const dx = e.clientX - g.x, dy = e.clientY - g.y
  if (Math.hypot(dx, dy) > 6) g.moved = true
  if (g.id === 'fly' || g.id === 'look') { const k = Math.max(1, Math.hypot(dx, dy) / 60); room.sticks[g.id].x = dx / 60 / k; room.sticks[g.id].y = dy / 60 / k }
  if (g.id.startsWith('knob:')) { const k = g.id.slice(5) as Knob; plant.change(k, fromDial(k, g.from + (dx - dy) / (e.shiftKey ? 1600 : 320))) }
  if (g.id === 'scrub') { const h = hitAll(e); if (h?.object === room.exp.mesh) { monitor.scrub(h.uv!.x, room.exp.pw, archive); drawDesk() } }
  if (g.id === 'head' && Math.abs(dx) > 40) turnGoal = dx > 0 ? 1 : 0
  if (g.id === 'screen' && active === ROV) { robot.yaw += e.movementX * 0.003; robot.pitch = THREE.MathUtils.clamp(robot.pitch + e.movementY * 0.003, -1.35, 1.35) }
})
canvas.addEventListener('wheel', (e) => { const id = hitAll(e)?.object.userData.act as string | undefined; if (!id?.startsWith('knob:')) return; e.preventDefault(); const k = id.slice(5) as Knob; plant.change(k, fromDial(k, toDial(k, plant.set[k]) - Math.sign(e.deltaY) * (e.shiftKey ? 0.002 : 0.01))) }, { passive: false })
const release = (e: PointerEvent) => {
  const g = grabs.get(e.pointerId); if (!g) return; grabs.delete(e.pointerId)
  if (g.id === 'fly' || g.id === 'look') room.sticks[g.id].x = room.sticks[g.id].y = 0
  if (g.id === 'screen' && !g.moved && e.type === 'pointerup') { if (lean < 0.02) focus = room.main.mesh; leanGoal = leanGoal ? 0 : 1 }
  if (g.id.startsWith('open:') && !g.moved && e.type === 'pointerup') { const a = document.createElement('a'); a.href = g.id.slice(5); a.target = '_blank'; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove() }
  if (g.id === 'back' && !g.moved) leanGoal = 0
  if (g.id === 'head') refresh()
}
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release)

function flyRobot(dt: number) {
  const k = (c: string) => (held.has(c) ? 1 : 0), btn = (id: string) => ([...grabs.values()].some((g) => g.id === id) ? 1 : 0), { fly, look } = room.sticks
  const fx = fly.x + k('KeyD') - k('KeyA'), fy = fly.y + k('KeyS') - k('KeyW'), lx = look.x + k('ArrowRight') - k('ArrowLeft'), ly = look.y + k('ArrowDown') - k('ArrowUp')
  const up = btn('up') + k('KeyR'), down = btn('down') + k('KeyF')
  robot.move = { x: fx, y: up - down, z: fy }; robot.look = { x: lx, y: ly }; robot.step(dt)
  if (up) pressed.set('up', 0.05); if (down) pressed.set('down', 0.05)
  const e = 1 - Math.exp(-dt * 18)
  for (const [s, x, y] of [[fly, fx, fy], [look, lx, ly]] as const) { s.group.rotation.y += (THREE.MathUtils.clamp(x, -1, 1) * 0.38 - s.group.rotation.y) * e; s.group.rotation.x += (THREE.MathUtils.clamp(y, -1, 1) * 0.38 - s.group.rotation.x) * e }
}
const smooth = (x: number) => x * x * (3 - 2 * x)
function place() { // the operator's eyes
  const asp = innerWidth / innerHeight, tall = asp < 1.25, w = room.WIN
  const seat = tall ? new THREE.Vector3(0, 1.62, 1.62) : new THREE.Vector3(0, 1.62, 1.24), aimAt = tall ? new THREE.Vector3(0, 1.22, -0.6) : new THREE.Vector3(0, 1.36, -0.7)
  const k = smooth(lean), t = smooth(turn), fov0 = tall ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.max(0.42 / asp, 0.4))) : 58, fov = THREE.MathUtils.lerp(fov0, tall ? 76 : 62, t)
  const { width: fw, height: fh } = (focus.geometry as THREE.PlaneGeometry).parameters, centre = focus.getWorldPosition(new THREE.Vector3())
  const need = Math.max(fh * 0.525, (fw * 0.523) / asp) / Math.tan(THREE.MathUtils.degToRad(fov / 2)), near = focus.getWorldDirection(new THREE.Vector3()).multiplyScalar(need).add(centre)
  eye.position.copy(seat).lerp(near, k).lerp(new THREE.Vector3(-0.12, 1.6, 0.5), t)
  // turn through an arc rather than sliding, as a head does
  const d0 = aimAt.lerp(centre, k).sub(eye.position), d1 = new THREE.Vector3(w.x, w.y, w.z).sub(eye.position), a0 = Math.atan2(d0.x, -d0.z), a1 = Math.atan2(d1.x, -d1.z)
  const yaw = THREE.MathUtils.lerp(a0, a1, t) + headNow.x * 0.09 * (1 - k), pitch = THREE.MathUtils.lerp(Math.atan2(d0.y, Math.hypot(d0.x, d0.z)), Math.atan2(d1.y, Math.hypot(d1.x, d1.z)), t) + headNow.y * 0.04 * (1 - k)
  eye.translateX(0); eye.position.x += headNow.x * 0.07 * (1 - k) * (1 - t); eye.position.z -= headNow.x * 0.32 * t; eye.position.y += headNow.y * (0.03 + 0.12 * t) * (1 - k)
  eye.fov = fov; eye.aspect = asp; eye.updateProjectionMatrix(); eye.lookAt(eye.position.clone().add(new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)))); eye.updateMatrixWorld()
}
function size() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * (detail < 0.7 ? 0.75 : 1)); renderer.setSize(innerWidth, innerHeight, false)
  const w = Math.round(1120 * detail); feed.c.setSize(w, Math.round(w / ASPECT))
  const pr = Math.min(1500 / Math.max(innerWidth, innerHeight), renderer.getPixelRatio()) * detail; pane.c.setSize(Math.round(innerWidth * pr), Math.round(innerHeight * pr))
  pane.final.uniforms.uAspect.value = innerWidth / innerHeight; renderer.getDrawingBufferSize(room.paneMat.uniforms.uRes.value)
}
addEventListener('resize', size); size()

let osdAge = 0, deskAge = 0, tick = 0
function frame(t: number, dt: number) {
  uniforms.uTime.value = t; feed.final.uniforms.uTime.value = pane.final.uniforms.uTime.value = t
  plant.step(dt); follow(dt, t); party.step(dt); uniforms.uPower.value = level * (1 + 0.035 * Math.sin(t * 5.1) * Math.sin(t * 2.3))
  flyRobot(dt); 
  model.position.copy(robot.pos); model.quaternion.copy(robot.quat)
  const f = new THREE.Vector3(0, 0.02, -0.06).applyQuaternion(model.quaternion).add(robot.pos); headlamp.set(f.x, f.y, f.z, robot.lamp ? 0.045 : 0)
  breakUp = Math.max(0, breakUp - dt * 2.8); lampTest = Math.max(0, lampTest - dt)
  room.main.mat.uniforms.uBreak.value = breakUp; for (const s of [room.main, ...room.small]) s.mat.uniforms.uTime.value = t
  room.glow.intensity = 0.12 + 0.63 * level; room.spill.intensity = 9 * level; room.paneMat.uniforms.uGlow.value.setRGB(level, 0.3 * level, 0.6 * level)
  room.cover.rotation.x += ((coverOpen ? -1.9 : 0) - room.cover.rotation.x) * (1 - Math.exp(-dt * 12))
  for (const [id, b] of room.buttons) { const p = (pressed.get(id) ?? 0) - dt; pressed.set(id, p); b.cap.position.z = b.z - (p > 0 ? 0.007 : 0) }
  lean += Math.sign(leanGoal - lean) * Math.min(Math.abs(leanGoal - lean), dt * 2.2); turn += Math.sign(turnGoal - turn) * Math.min(Math.abs(turnGoal - turn), dt * 1.5); headNow.lerp(head, 1 - Math.exp(-dt * 5))
  if ((osdAge += dt) > (active === ROV ? 0.12 : 0.25)) { osdAge = 0; drawOsd() }
  if ((deskAge += dt) > 0.2) { deskAge = 0; drawDesk() }
  drawDials(); place(); if (blind) { room.scene.updateMatrixWorld(); return }
  if (turn < 0.95) { if (tick++ % 3 === 0 && lean < 0.9) drawThumb(Math.floor(tick / 3) % 4); drawMain() }
  if (turn > 0.02) drawWindow()
  renderer.render(room.scene, eye)
}
room.scene.updateMatrixWorld(true); refresh()
if (q.has('test')) Object.assign(window, { __desk: { room, act, plant, archive, ions, party, monitor, research, robot, state: () => ({ active, x: robot.pos.x, yaw: robot.yaw, ions: ions.alive, on: ions.on, sample: ions.sample, status: plant.status.join('|'), sw: Object.values(plant.sw).map(Number).join(''), field: plant.field, set: plant.set, T: view.r?.now.T, t: view.r?.t, net: view.r?.now.net, verdict: view.shot?.verdict, number: view.shot?.id, shots: archive.shots.length, live: view.live, pos: archive.pos, playing: archive.playing, speed: archive.speed, seed: ions.set.seed, saved: archive.saved, running: plant.running, alarms: [...plant.lit].join(' '), turn, lean, left: left.tab, right: right.tab, coverOpen, slow: view.r?.slow, ionSlow: stats.slow }), at: (id: string) => { const o = id === 'pad0' ? room.tabs[0].mesh : id === 'pad1' ? room.tabs[1].mesh : id === 'main' ? room.main.mesh : id === 'exp' ? room.exp.mesh : room.pick.find((p) => p.userData.act === id)!; const v = o.getWorldPosition(new THREE.Vector3()).project(eye); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight] } } })
if (still) { // one frame for a picture: ?still&fire=2&wait=0.5&press=a,b&pad=0&look
  if (q.has('fire')) { plant.load(+q.get('fire')!); plant.quickStart(); plant.fire() }
  ;(q.get('press') ?? '').split(',').filter(Boolean).forEach(act); breakUp = 0
  if (q.has('pad')) { focus = room.tabs[+q.get('pad')!].mesh; lean = leanGoal = 1 } if (q.has('lean')) lean = leanGoal = 1
  if (q.has('exp')) { focus = room.exp.mesh; lean = leanGoal = 1 }
  if (q.has('research')) monitor.page = 'research'
  if (q.has('look')) turn = turnGoal = 1
  if (q.has('tab')) { left.tab = +q.get('tab')!; right.tab = +q.get('tab')! }
  const shoot = () => { follow(0, 9); if (plant.win) { party.start(true); party.step(3.6) } level = view.plasma ? 1 : 0; frame(3.7, 0); drawDesk(); drawOsd(); for (let i = 0; i < 4; i++) drawThumb(i); if (turn) drawWindow(); renderer.render(room.scene, eye); document.title = 'ready' }
  let n = 0; const wait = +(q.get('wait') ?? 5), go = () => { if (q.has('fire')) { plant.step(0.1); follow(0, n * 0.1) } if (n++ < Math.max(wait, 12)) setTimeout(go, 30); else shoot() }; go()
} else if (blind) { let t = 0; setInterval(() => frame((t += 0.05), 0.05), 20) } else {
  let last = performance.now(), slow = 0, n = 0
  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - last) / 1000, 0.1); last = now; frame(now / 1000, dt)
    slow += dt; if (++n === 45) { const ms = (slow / n) * 1000; if (ms > 24) { if (steps.main > 38) steps.main -= 14; else if (detail > 0.45) { detail *= 0.82; size() } } slow = 0; n = 0 }
  })
}
