import { degrees, doseWords, glow, holdWords, kev, milestone, onSuit, suitWords, wallWords } from './physics/hot'
import { BREACH, Wall, coilStrain } from './physics/hazards'
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { PLASMA, buildReactor } from './view/reactor'
import { FINAL_F } from './view/glsl'
import { IonLayer } from './view/ionLayer'
import { drawStrip, IonStats, RobotTablet, ShotTablet } from './console/displays'
import { Plant, dotWeight, fromDial, power, showKnob, slowed, time, toDial, type Alarm, type Knob, type Switch } from './console/plant'
import { loadGfx, settingsSheet } from './console/gfx'
import { Sound, type Where } from './console/sound'
import { Voice, type Line } from './console/voice'
import lines from './console/pa/lines.json'
import { Tour, seenGuide } from './guide/tour'
import manual from './guide/manual.html?raw'
import { Party } from './console/party'
import { Glass } from './console/glass'
import { Robot } from './console/robot'
import { buildRoom, canvasTex } from './console/room'
import { ExperimentMonitor } from './console/experiment'
import { Archive, ionsAt, type View, netIs } from './console/recorder'
import { Research } from './research/feed'
import { Auto } from './research/auto'
import { about, autoSheet } from './console/autosheet'
import { CloudLink } from './research/clouds'
import { cloudSheet } from './console/cloudsheet'
import { Coffee } from './console/coffee'
import { Logbook } from './research/logbook'
import { logSheet } from './console/logsheet'
import { bestSheet } from './console/bestsheet'
import { realSheet } from './console/realsheet'
import './style.css'

const q = new URLSearchParams(location.search), still = q.has('still'), blind = q.has('blind') // blind = run everything but the drawing, for tests
const canvas = document.querySelector('canvas')!, status = document.getElementById('status')!
const gfx = loadGfx(q.get('gfx'), q.has('phone') ? true : undefined)
let renderer: THREE.WebGLRenderer
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: gfx.msaa > 0, powerPreference: 'high-performance' }) }
catch (e) { status.className = 'fail'; status.textContent = 'This browser has 3D graphics (WebGL) turned off, so the control room cannot be drawn.'; throw e }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
const { scene, uniforms, robot: model, headlamp, metalDetail } = buildReactor()
const ions = new IonLayer(); scene.add(ions.group)
const room = buildRoom(renderer), robot = new Robot(), archive = new Archive(() => refresh(), !still), plant = new Plant(archive), monitor = new ExperimentMonitor(), research = new Research(() => queueMicrotask(() => refresh()), !still && !blind), party = new Party(), stats = new IonStats(), left = new ShotTablet(), right = new RobotTablet()
const sound = new Sound(), voice = new Voice(sound); voice.quiet = () => guiding()
// everything the machine wants to tell the operator
const SAID: Partial<Record<string, string>> = { ready: 'Machine ready', scram: 'SCRAM', explode: 'Magnet exploded', quench: 'Magnet quench', melt: 'Wall burned through', melting: 'Wall started to melt', warming: 'Magnet cooling lost', saved: 'Magnet cooling back', strain: 'Coils under strain', clear: 'Emergency over', over: 'Limits off', safe: 'Limits back on', sealed: 'Heat leak off' }
plant.onstage = (s) => {
  if (SAID[s]) labBook.note(SAID[s])
  const bad = s === 'quench' || s === 'melt' || s === 'explode'
  if (bad) { if (tour.on) tour.stop(); shake = s === 'explode' ? 1 : 0.5; dip = 1.6; if (s === 'explode') { wrecked = true; flash = 1 } sound.quench(); again = 1; monitor.boot = false }
  if (bad && plant.emergency!.glass) { glass.burst(); sound.shatter(); shake = 1; glassSaid = false; goTo('window') }
  if (s === 'clear') { wrecked = false; glass.mend(); $('alert').classList.remove('min') }
  if (s === 'ruin' || s === 'dare' || s === 'past') { dip = Math.max(dip, s === 'past' ? 0.3 : 0.6); shake = Math.max(shake, s === 'past' ? 0.1 : 0.3); sound.groan(s === 'past' ? 0.4 : 0.9); warnShut = '' }
  if (s === 'sealed' && gfx.phone) { $('meaning').classList.add('min'); $('meaning-key').textContent = 'More' }
  if (s === 'cryo' || s === 'bank' || s === 'field') { sound.relay(); dip = Math.max(dip, s === 'bank' ? 0.7 : 0.35) }
  if (s === 'final' || s === 'strain' || s === 'warming') dip = Math.max(dip, 0.5)
  voice.say(s as Line, bad || ['warming', 'final', 'strain', 'hot', 'clear', 'ruin', 'dare', 'melting', 'bulge', 'five', 'ten', 'sealed'].includes(s)); refresh()
}
const glass = new Glass(room.WIN, matchMedia('(prefers-reduced-motion: reduce)').matches); room.scene.add(glass.group)
const coffee = new Coffee(room, sound, matchMedia('(prefers-reduced-motion: reduce)').matches, (l) => { voice.say(l); status.textContent = lines[l] })
let told: { groan?: boolean; crack?: boolean; now?: boolean; hush?: boolean } = {}, cracked = 0, tremble = 0, buzzAt = 0, looked = 0, ghostAt = 9 + Math.random() * 25, ghostAge = 9
/** Now and then, with the machine idle, the window reflects someone standing behind you. For show only, and never while there is a plasma to look at. */
function ghost(dt: number, busy: boolean) { const g = room.spook, m = g.material as THREE.MeshBasicMaterial; if (turn > 0.95 && gfx.mood && !busy && !view.plasma && !still) { looked += dt; if (looked > ghostAt) { looked = 0; ghostAt = 60 + Math.random() * 120; ghostAge = 0 } } else looked = Math.max(0, looked - dt); ghostAge += dt; const k = ghostAge < 3.2 ? Math.min(1, ghostAge / 1.6) * (ghostAge > 2.9 ? 0 : 1) : 0; m.opacity = (busy || turn < 0.9 ? 0 : 0.15) * k; g.visible = m.opacity > 0.002 }
let glassSaid = true, shake = 0, dip = 0, flash = 0, wrecked = false, again = 0, flick = 6, flickAge = 9; const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
/** Lamps, beacons, dust and shaking. Brighter as the machine wakes, red and dark in an emergency. Never more than two or three dips a second. */
function mood(dt: number, t: number) {
  const em = !!plant.emergency, wake = Math.max(plant.charge, (293 - plant.magnetT) / 273 * 0.6), L = room.lamps
  dip = Math.max(0, dip - dt * 1.1); flash = Math.max(0, flash - dt * 2.5); shake = Math.max(0, shake - dt * (shake > 0.4 ? 0.5 : 0.7))
  flickAge += dt; if (gfx.mood && !calm && !still && (flick -= dt) < 0) { flick = 4 + Math.random() * 14; flickAge = 0; if (Math.random() < 0.5) sound.relay() }
  // the closer to the limit, the more the room comes apart around you
  const D = em ? 1 : plant.danger, push = !em && D > 0.03; tremble = calm ? 0 : em ? 0.12 : Math.max(0, D - 0.12) ** 1.4 * 0.42; if (push) flick -= dt * 3.5 * D * D
  if (push && D > 0.45 && plant.strain > 0.5 && !told.groan) { told.groan = true; voice.say('groan') }
  const cracks = em ? 0 : D > 0.62 && plant.strain > 0.6 ? (D - 0.62) / 0.38 : 0; if (cracks > cracked + 0.14) { cracked = cracks; sound.crack(0.5 + 0.5 * cracks); dip = Math.max(dip, 0.45); shake = Math.max(shake, 0.35); if (cracks > 0.3 && !told.crack) { told.crack = true; voice.say('crack', true) } }
  if (!em && plant.strain >= 1 && !told.now) { told.now = true; voice.say('now', true) }
  if (!em && plant.tear > 0.88 && !told.hush) { told.hush = true; voice.stop(); sound.silence(t) } // one breath of nothing
  if (!em && D < 0.35) { told = {}; cracked = 0 }
  const beat = 1.05 - 0.55 * D, pulse = calm || still ? 0.7 : em ? (0.5 + 0.5 * Math.cos(t * 8.4)) ** 1.5 : Math.exp(-3.2 * ((t % beat) / beat)); $('dread').style.opacity = String(em ? 0.25 + 0.75 * pulse : D > 0.3 ? ((D - 0.3) / 0.7) * (0.35 + 0.5 * pulse) : 0)
  if (!still && !calm && D > 0.55 && !em && t > buzzAt) { buzzAt = t + 1.1 - 0.5 * D; try { navigator.vibrate?.([40, 90, 30]) } catch { /* no buzzer */ } }
  const f = flickAge < 0.07 || (flickAge > 0.42 && flickAge < 0.5) ? 0.35 : 1, base = gfx.mood ? 0.52 + 0.33 * wake : 1, on = (em ? 0.14 : base * (1 - 0.65 * Math.min(1, dip)) * (1 - 0.55 * D)) * f
  L.key.intensity = 17 * on; L.flood.intensity = 7 * (em ? 0.25 : on); L.rim.intensity = (em ? 3 : 5) * (0.5 + 0.5 * on); L.rim.color.setHex(em || D > 0.62 ? 0xff4a30 : gfx.mood ? 0x7fb4d8 : 0x7fa8ff); L.key.color.setHex(gfx.mood ? 0xf2deae : 0xffdcb0)
  room.scene.environmentIntensity = envBase * (em ? 0.45 : 0.75 + 0.25 * on) + flash * 1.2
  const turnBy = (p: number) => (calm || still ? 0.55 : (0.5 + 0.5 * Math.cos(t * 3.9 + p)) ** 3) // about 0.6 turns a second
  room.beacon.intensity = em ? 7 + 34 * turnBy(0) : D > 0.45 ? 3 + 20 * D * turnBy(0) : plant.warming || plant.lit.has('coil') ? 6 * turnBy(0) : 0; room.domes.forEach((m, i) => (m.emissiveIntensity = room.beacon.intensity ? 0.6 + 5 * turnBy(i * 3.14) : 0)); room.beacon.position.x = (turn > 0.5 ? -1 : 0) + (calm || still ? 0 : 1.1 * Math.sin(t * 1.95)); ghost(dt, em || push)
  room.dust.visible = gfx.mood; room.dust.rotation.y = 0.05 * Math.sin(t * 0.05); room.dust.position.y = 0.05 * Math.sin(t * 0.13) + 0.02 * shake * Math.sin(t * 40)
  const u = room.paneMat.uniforms, ease = (k: { value: number }, to: number, up: number) => (k.value += (to - k.value) * (1 - Math.exp(-dt * (to > k.value ? up : 0.8)))); glass.seep = em && plant.emergency!.id !== 'melt' ? 0.3 : 0; u.uTime.value = t; glass.step(dt, t); ease(u.uCrack, wrecked || glass.broken ? 1 : cracked * 0.75, 9); ease(u.uHole, glass.broken ? 1 : 0, 30); ease(u.uSmoke, em && plant.emergency!.id !== 'melt' ? 1 : 0, 1.5); ease(u.uHot, wrecked ? 1 : 0, 9)
  if (wrecked) breakUp = Math.max(breakUp, 0.85 + 0.1 * Math.sin(t * 2)); for (const s of room.small) s.mat.uniforms.uBreak.value = wrecked ? 0.9 : 0
  if (em && !plant.emergency!.silenced && (again -= dt) < 0 && !voice.busy) { if (!glassSaid) { glassSaid = true; again = 8; voice.say('glass') } else { again = 11; voice.say('again') } }
  voice.step(dt, gfx.mood && !plant.running && !em && !still)
}
let alertWas = '', warnShut = '', suited = false, suitAir = 7 * 3600, wallK = 300, wordsAt = 0, puff = 0
/** Wall temperature to show: the live one, or worked out again from the recording when replaying. */
let replayed: { id: number; i: number; t: number; w: Wall } | null = null
function wallNow() {
  const s = view.shot, r = view.r; if (view.live || !s || !r) return plant.hurt
  const n = s.recs.indexOf(r); if (!replayed || replayed.id !== s.id || replayed.i > n) replayed = { id: s.id, i: -1, t: 0, w: new Wall() }
  while (replayed.i < n) { const q = s.recs[++replayed.i]; replayed.w.heat(q.now.wallLoad, q.t - replayed.t); replayed.t = q.t } return replayed.w
}
/** The glowing wall, the warnings, the space suit, and what it would all mean for real. */
function heat(dt: number, t: number) {
  const W = wallNow(), K = Math.min(W.T, 3750); wallK += (K - wallK) * (dt ? 1 - Math.exp(-dt * 4) : 1); uniforms.uWallK.value = wallK; uniforms.uMelt.value = Math.min(1, W.melted / BREACH)
  const [r, g, b] = glow(wallK), v = Math.min(1, r / 1.35); if (v > 0.002 && !wrecked) { room.spill.intensity += 30 * v; const m = v / (v + 0.3 * level + 0.01), c = Math.max(r, 1e-6); room.spill.color.lerp(new THREE.Color(1, g / c, b / c), m); room.glow.intensity += 1.4 * v; const p = room.paneMat.uniforms.uGlow.value as THREE.Color; p.setRGB(p.r + 0.3 * v, p.g + (0.3 * v * g) / c, p.b + (0.3 * v * b) / c) }
  // the suit goes on when the heat leak is off or the wall is truly hot, and stays on until it has cooled
  const need = gfx.suit && (plant.leakOff || wallK > (suited ? 600 : 1200)); if (need !== suited) { suited = need; $('suit').hidden = !need; if (need) suitAir = 7 * 3600 }
  if (suited) { suitAir = Math.max(0, suitAir - dt); puff += dt / (4.4 - 2.2 * plant.danger); const a = puff % 1; ($('suit').children[1] as HTMLElement).style.opacity = calm ? '0.12' : String(a > 0.46 ? 0.5 * Math.sin(((a - 0.46) / 0.54) * Math.PI) : 0) }
  if (t - wordsAt < 0.25 && dt) return; wordsAt = t
  const E = plant.emergency, P = plant.peril, near = !E && plant.eta < 30, asked = plant.dare > 0, l = near ? 4 : asked ? 3 : P.level, box = $('warn')
  const k = near ? plant.doom : `${asked}${P.title}`, show = !E && l > 0 && k !== warnShut && (near || asked || plant.fright > 0.02 || P.level >= 2); box.hidden = !show
  if (show) { box.dataset.l = String(l); box.dataset.k = k; box.children[0].textContent = near ? `${plant.doom} in ${Math.max(0, Math.ceil(plant.eta))} s` : asked ? 'Are you sure?' : P.title; box.children[1].textContent = near ? (plant.doom === 'Magnet quench' ? 'Turn Cryo back on, or SCRAM' : plant.doom === 'Magnet tears apart' ? 'Turn the field down, or SCRAM' : 'Turn the heating down, or SCRAM') : asked ? `${P.title}. Press Fire again to do it anyway.` : P.why }
  const n = view.plasma ? view.r?.now : undefined, shot = view.shot?.p, card = $('meaning'), on = !!n && !!shot && !E && (!!shot.sealed || wallK > 800); card.hidden = !on; const close = !['room', 'window', 'reactor', 'robot'].includes(place0); card.classList.toggle('slim', close); $('suit').classList.toggle('low', close)
  if (on) { const [, head, why] = milestone(n.T), q = onSuit(wallK), say = (c: string, s: string) => { const e = card.querySelector(c)!; if (e.textContent !== s) e.textContent = s }; say('h2', head); say('.deg', degrees(n.T)); say('.plasma', `${why} ${holdWords(n, shot.radius)}`); say('.wall', wallWords(wallK)); say('.you', `${suitWords(q)} ${doseWords(n)}`) }
  if (suited) { const s = Math.floor(suitAir), two = (x: number) => String(x).padStart(2, '0'); $('suit').children[2].textContent = `Suit air ${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}\nHeat on suit ${(onSuit(wallK) / 1000).toFixed(1)} kW/m²\nRoom oxygen ${(E?.air ?? 20.9).toFixed(1)}%` }
}
function alertBox() {
  const E = plant.emergency, e = E && E.glass && E.age < 2.6 && !still ? null : E, box = $('alert'), key = e ? `${e.id}${e.silenced}` : ''; if (e) $('alert-air').textContent = `Oxygen in this room: ${e.air.toFixed(1)}%, ${e.air >= 19.5 ? 'safe to breathe' : suited ? 'but your suit has its own air' : e.air > 16 ? 'below the safe 19.5%' : e.air > 10 ? 'you would feel faint' : e.air > 6 ? 'you would pass out within minutes' : 'you would pass out in a breath or two'}`; if (key === alertWas) return; alertWas = key; box.hidden = !e; if (!e) return
  $('alert-title').textContent = e.title; $('alert-why').textContent = e.why; $('alert-todo').textContent = e.todo; $('alert-ok').textContent = e.silenced ? 'Making it safe' : 'Evacuate'; ($('alert-ok') as HTMLButtonElement).disabled = e.silenced
}
let envBase = 0.13; party.onsound = (big) => sound.win(big)
plant.records = () => research.records; plant.onwin = (big) => { party.start(big); if (plant.win!.title.startsWith('Net power')) voice.say('net'); status.textContent = `${plant.win!.title}. ${plant.win!.sub}` }; room.scene.add(party.group)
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
  return { c, pass, final, bloom: c.passes[1] }
}
const feed = pipeline(ASPECT, 0.12), pane = pipeline(1, 0)
const hdr = new THREE.WebGLRenderTarget(400, 250, { type: THREE.HalfFloatType, samples: 4 })
const thumbQuad = new FullScreenQuad(finalMat(ASPECT, 0.12)), thumbs = CAMS.slice(0, 4).map(() => new THREE.WebGLRenderTarget(400, 250))

let active = Math.min(+(q.get('cam') ?? 1) - 1, ROV), breakUp = 0, detail = 1, lean = 0, leanGoal = 0, turn = 0, turnGoal = 0, coverOpen = false, lampTest = 0
let glowOn = true, level = 0, view: View = archive.view(0), shaped = -1
const steps = { main: 80, thumb: 44 }, view0 = { x: 0, y: 0, w: innerWidth, h: innerHeight }
function lens(cam: THREE.PerspectiveCamera, px: number, march: number) { cam.updateMatrixWorld(); uniforms.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); ions.uniforms.uPx.value = px; uniforms.uSteps.value = march }
function aim(i: number, px: number, march: number) {
  const { cam } = CAMS[i]
  if (i === ROV) { cam.position.copy(robot.pos); cam.quaternion.copy(robot.quat); cam.translateZ(-0.045) }
  lens(cam, px, march); model.visible = i !== ROV; return cam
}
function drawMain() { feed.pass.camera = aim(active, feed.c.renderTarget1.height, steps.main); feed.c.render(); room.main.mat.uniforms.feed.value = room.rov.material.uniforms.feed.value = feed.c.readBuffer.texture }
function drawThumb(i: number) {
  const cam = aim(i, hdr.height, steps.thumb); renderer.setRenderTarget(hdr); renderer.clear(); renderer.render(scene, cam)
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
    if (gfx.phone) { drawOsdBig(g, w, h); return }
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
function drawOsdBig(g: CanvasRenderingContext2D, w: number, h: number) {
  const s = view.shot, r = view.r; g.font = `700 50px ${FONT}`; text(g, active === ROV ? 'ROBOT' : `CAM ${active + 1} ${CAMS[active].name}`, 40, 84)
  if (view.plasma && s && r) { text(g, `${view.live ? 'SHOT' : 'REPLAY'} ${s.id}`, w - 40, 84, 'right'); if (active !== ROV) { text(g, `T+ ${time(r.t).join(' ')}`, w - 40, h - 44, 'right'); g.font = `700 36px ${FONT}`; text(g, view.live ? slowed(r.slow) : `${archive.speed}x`, w - 40, h - 100, 'right'); if (glowOn) text(g, 'GLOW: ARTWORK', 40, h - 44) } } else text(g, 'NO PLASMA', w - 40, 84, 'right')
  if (active === ROV) { const { plasma, wall } = robot.gaps(); g.font = `700 42px ${FONT}`; text(g, `WALL ${wall.toFixed(1)} cm`, 40, 150); if (ions.on) text(g, `PLASMA ${plasma.toFixed(1)} cm`, 40, 204) }
}
function drawDesk(all = false) {
  const t = uniforms.uTime.value; stats.update(ions, t)
  look()
  if (all || sees(room.strip.mesh)) room.strip.redraw((g, w, h) => drawStrip(g, w, h, plant, view))
  if (all || sees(room.tabs[0].mesh)) room.tabs[0].redraw((g, w, h) => left.draw(g, w, h, plant, view))
  if (all || sees(room.tabs[1].mesh)) room.tabs[1].redraw((g, w, h) => right.draw(g, w, h, robot, active, ions, stats, dotWeight(view.shot?.p ?? plant.set, ions.set.count)))
  if (all || sees(room.exp.mesh)) room.exp.redraw((g, w, h) => (gfx.phone ? monitor.drawBig(g, w, h, archive, view, plant, research) : monitor.draw(g, w, h, archive, view, plant, research)))
  hud(); alertBox(); if (all || sees(room.sections.clipboard)) notes()
  for (const [id, set] of room.alarms) { const a = plant.lit.get(id as Alarm); set(lampTest > 0 || a === 'seen' || (a === 'new' && (still || t % 0.8 < 0.5))) } // about one flash a second
  for (const [id, set] of room.switches) set(plant.sw[id as Switch])
  room.buttons.get('fire')!.lit(!plant.next && !plant.running && (plant.dare <= 0 || calm || Math.floor(plant.dare * 2) % 2 === 0)); room.buttons.get('quick')!.lit(plant.auto); room.buttons.get('override')!.lit(plant.unlocked); room.buttons.get('auto')!.lit(auto.on); room.buttons.get('seal')!.lit(plant.leakOff); room.rov.visible = right.tab === 0
}
/** The clipboard: what this shift has done and what comes next. */
function notes() {
  const r = link.runs.find((q) => q.tests.length), ok = r?.tests.filter((t) => t.ok).length ?? 0, shots = archive.shots.length
  coffee.write('SHIFT NOTES', [{ text: 'Machine started up', done: !plant.next }, { text: `Shots on record: ${shots}`, done: shots > 0 }, { text: `Auto experiments: ${(auto.fired / 1e6).toFixed(1)} million`, done: auto.fired > 0 }, { text: `Phase 2, simulator checked: ${r ? `${ok} of ${r.tests.length}` : 'not yet'}`, done: !!r && ok === r.tests.length }, { text: 'Next: do big orbits beat turbulence?', done: false }])
}
function drawDials() { // needles follow every frame
  const r = view.plasma ? view.r?.now : undefined
  room.needles['TEMPERATURE'](r?.T ?? 0); room.needles['MAGNETIC FIELD'](view.live ? plant.field : view.r?.field ?? 0); room.needles['HOLD TIME'](r?.tau ?? 0); room.needles['HEATING'](r?.heat ?? 0)
  const lv = plant.peril.level, tone = lv >= 3 ? '#ff5a40' : lv ? '#ffb648' : ''
  for (const [id, set] of room.knobs) { const k = id as Knob, v = plant.set[k]; set(toDial(k, v), showKnob(k, v), tone && (k === 'B' ? coilStrain(v) > 0.32 : k === 'heat' && coilStrain(plant.set.B) <= 0.32) ? tone : undefined) }
}

// ---- the plasma in the 3D view follows the shot
plant.onstart = () => { if (!still) real.run(archive.live!.p, `shot ${archive.live!.id}`); left.tab = left.tab === 0 ? 1 : left.tab; status.textContent = `Shot ${archive.live!.id} fired`; sound.fire(); monitor.boot = false; dip = 1.3; shake = Math.max(shake, 0.32); try { navigator.vibrate?.(180) } catch { /* no buzzer */ } }
plant.onend = (s) => { left.tab = 2; sound.over(s.ending); if (s.ending === 'beta') { shake = 0.45; dip = 1.2 } if (!plant.emergency && s.verdict !== 'scram') voice.say(s.ending === 'beta' ? 'burst' : 'lost'); status.textContent = `Shot over: ${s.verdict}` }
function follow(dt: number, now: number) {
  archive.step(dt); view = archive.view(plant.clock)
  const { shot: s, r } = view
  if (s && s.id !== shaped) { shaped = s.id; PLASMA.half = Math.min(4.2, (PLASMA.radius * s.p.length) / (2 * s.p.radius)); uniforms.uPlasma.value.set(PLASMA.radius, PLASMA.half); robot.cm = (s.p.radius * 100) / PLASMA.radius }
  const goal = view.plasma && s && r ? 0.3 + 0.7 * Math.min(1, r.now.T / s.p.T0) ** 0.4 : 0; level += (goal - level) * (1 - Math.exp(-dt * (goal > level ? 9 : 3.5)))
  if (s) uniforms.uTurb.value = Math.min(s.p.turbulence, 2)
  ions.follow(view.plasma && s ? ionsAt(s, view.w) : null, now); uniforms.uFog.value = glowOn ? 0.4 * level : 0
}

// ---- draw only what the operator can see
const frustum = new THREE.Frustum(), sees = (m: THREE.Mesh) => frustum.intersectsObject(m)
function look() { frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)) }

// ---- phone buttons around the screen
const $ = (id: string) => document.getElementById(id)!, html = (s: string) => s.replace(/[&<]/g, (c) => (c === '&' ? '&amp;' : '&lt;')); let hudWas = ''
function hud() {
  if (!gfx.phone) return
  const r = view.plasma ? view.r!.now : null, [a] = view.live || !view.plasma ? plant.status : ['Replay'], lit = [...plant.lit.keys()].filter((k) => k !== 'net' && k !== 'hypo' && k !== 'out')
  const h = plant.win && plant.running ? `<b class="good">${html(plant.win.title)}</b>in the model` : `<b${lit.length ? ' class="warn"' : ''}>${html(a)}</b>${r ? `${kev(r.T)}<br>${netIs(view.shot!, view.r!) === 'coasting' ? 'coasting' : `net ${power(r.net).join(' ')}`}` : plant.emergency || plant.next ? html(plant.status[1]) : 'No plasma'}`
  if (h !== hudWas) { hudWas = h; $('hud').innerHTML = h }
  const k = $('main-key'), t = plant.running || plant.lit.has('coil') || plant.warming ? 'SCRAM' : plant.auto ? 'Skip wait' : plant.next ? 'Start up' : plant.dare > 0 ? 'Fire anyway' : 'Fire'; if (k.textContent !== t) { k.textContent = t; k.className = t === 'SCRAM' ? 'hot' : 'hot go' }
}
/** A button that answers to the finger itself: browsers can swallow the click that follows a drag. */
function press(el: HTMLElement, f: () => void) {
  let from: [number, number] | null = null, done = 0
  el.addEventListener('pointerdown', (e) => (from = e.pointerType === 'mouse' ? null : [e.clientX, e.clientY]))
  el.addEventListener('pointerup', (e) => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 24) { done = performance.now(); f() } from = null })
  el.addEventListener('click', () => { if (performance.now() - done > 700) f() })
}
let place0 = 'room'
/** Zoom to a part of the panel, back to the whole room, or round to the window. */
function goTo(where: string) {
  if (where === 'fly') { if (active !== ROV) act('cam4'); where = 'reactor' } // the sticks are no use without the picture
  if (where === 'robot' && active !== ROV) act('cam4')
  place0 = where; zoom = 1; mid.set(0.5, 0.5); slip.set(0, 0); gaze.set(0, 0); turnGoal = where === 'window' ? 1 : 0
  const m = room.sections[where]; if (m) { focus = m; leanGoal = 1 } else leanGoal = 0
  if (where !== 'reactor') document.body.classList.remove('flying'); else if (active === ROV) document.body.classList.add('flying')
  refresh()
}
document.querySelectorAll<HTMLElement>('[data-go]').forEach((b) => press(b, () => { if (b.dataset.go === 'robot') goTo(active === ROV && place0 === 'reactor' ? 'robot' : 'fly'); else goTo(b.dataset.go!) }))
const closer = (k: number) => { const c = new THREE.Vector2(0.5, 0.5); zoomTo(zoom * k, under(c), c) }
document.querySelectorAll<HTMLElement>('[data-turn]').forEach((b) => press(b, () => { if (turnGoal) goTo('room'); const d = +b.dataset.turn!; lookBy(leanGoal ? d * across * 0.5 : d * 0.45, 0) }))
document.querySelectorAll<HTMLElement>('[data-zoom]').forEach((b) => press(b, () => closer(+b.dataset.zoom!)))
press($('main-key'), () => { if ($('main-key').textContent === 'SCRAM') act('scramnow'); else if (plant.next) { act('quick'); if (plant.auto && place0 === 'room') goTo('data') } else { act('fire'); if (place0 === 'room' || place0 === 'setup' || place0 === 'knobs' || place0 === 'switches') goTo('reactor') } })
press($('cam-key'), () => { act('cam' + (place0 === 'reactor' ? (active + 1) % 5 : active)); goTo('reactor') })
press($('suggest-key'), () => { monitor.big = 'list'; act('exp:suggest'); goTo('data') })
for (const id of ['fly', 'look'] as const) { const el = $(id), dot = el.querySelector('i')!, set = (x: number, y: number) => { room.sticks[id].x = x; room.sticks[id].y = y; dot.style.transform = `translate(${x * 32}px,${y * 32}px)` }
  const move = (e: PointerEvent) => { const b = el.getBoundingClientRect(), x = (e.clientX - b.x - b.width / 2) / 42, y = (e.clientY - b.y - b.height / 2) / 42, k = Math.max(1, Math.hypot(x, y)); set(x / k, y / k) }
  el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); move(e) }); el.addEventListener('pointermove', (e) => { if (el.hasPointerCapture(e.pointerId)) move(e) }); for (const n of ['pointerup', 'pointercancel'] as const) el.addEventListener(n, () => set(0, 0)) }
document.querySelectorAll<HTMLElement>('[data-hold]').forEach((b) => { b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); held.add(b.dataset.hold!) }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => held.delete(b.dataset.hold!)) })

// ---- controls
const lit = (id: string, on: boolean) => room.buttons.get(id)!.lit(on)
function refresh() {
  for (let i = 0; i < 5; i++) lit('cam' + i, i === active)
  document.body.classList.toggle('near', leanGoal > 0)
  document.querySelectorAll<HTMLElement>('[data-go]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.go === (place0 === 'reactor' && active === ROV ? 'robot' : place0))))
  room.small.forEach((s, i) => (s.tally!.emissiveIntensity = i === active ? 3 : 0))
  lit('ions', ions.wanted); lit('fog', glowOn); lit('energy', ions.uniforms.uEnergy.value > 0); lit('lamp', robot.lamp); lit('window', turnGoal > 0); lit('sound', !party.muted)
  drawOsd(); drawDesk()
}
const DID: Record<string, string> = { quick: 'Pressed Start up', fire: 'Pressed Fire', override: 'Pressed Limits off', seal: 'Pressed Heat leak off', scramnow: 'Pressed SCRAM', refill: 'Asked for coffee', auto: 'Opened full auto', ack: 'Acknowledged alarms' } // for the lab book
const held = new Set<string>(), pressed = new Map<string, number>()
function act(id: string) {
  if (DID[id]) labBook.note(DID[id]); else if (id.startsWith('sw:')) labBook.note(`Flicked ${id.slice(3)} ${plant.sw[id.slice(3) as Switch] ? 'off' : 'on'}`)
  pressed.set(id, 0.14); if (id.startsWith('sw:') || id === 'cover' || id.startsWith('scram')) { sound.clack(); if (id === 'sw:gas') sound.gas() } else if (id.startsWith('cam')) sound.camera(); else sound.click()
  if (id.startsWith('cam')) { const i = +id[3]; if (i !== active) { active = i; document.body.classList.toggle('flying', i === ROV && place0 === 'reactor'); breakUp = 1; status.textContent = `Now showing ${CAMS[i].name.toLowerCase()} camera` } }
  if (id.startsWith('exp:')) monitor.press(id.slice(4), archive, plant, research)
  if (id.startsWith('sw:')) plant.toggle(id.slice(3) as Switch)
  switch (id) {
    case 'ions': ions.wanted = !ions.wanted; ions.show(ions.on); break
    case 'fog': glowOn = !glowOn; break
    case 'energy': ions.uniforms.uEnergy.value = ions.uniforms.uEnergy.value ? 0 : 1; ions.wanted = true; ions.show(ions.on); break
    case 'lamp': robot.lamp = !robot.lamp; break
    case 'dock': robot.dock(); break
    case 'quick': if (plant.next) { monitor.boot = true; monitor.page = 'shots'; monitor.big = 'now' } plant.startUp(); break
    case 'override': plant.override(); break
    case 'seal': plant.seal(); break
    case 'auto': autos.open(); break
    case 'log': logs.open(); break
    case 'real': real.open(); break
    case 'best': best.open(); break
    case 'clouds': clouds.open(); void link.pull(); break
    case 'sip': coffee.sip(); break
    case 'refill': coffee.refill(!!plant.emergency); break
    case 'clipboard': goTo(place0 === 'clipboard' ? 'room' : 'clipboard'); break
    case 'fire': plant.fire(); break
    case 'ack': plant.ack(); break
    case 'test': lampTest = 1.5; break
    case 'sound': party.muted = !party.muted; break
    case 'window': turnGoal = turnGoal ? 0 : 1; leanGoal = 0; place0 = turnGoal ? 'window' : 'room'; break
    case 'cover': coverOpen = !coverOpen; break
    case 'scram': if (coverOpen) plant.scram(); else coverOpen = true; break
    case 'scramnow': coverOpen = true; plant.scram(); break
  }
  refresh()
}
document.querySelectorAll<HTMLElement>('[data-act]').forEach((b) => b.addEventListener('click', () => act(b.dataset.act!)))
const KEYS: Record<string, string> = { Digit1: 'cam0', Digit2: 'cam1', Digit3: 'cam2', Digit4: 'cam3', Digit5: 'cam4', KeyI: 'ions', KeyG: 'fog', KeyE: 'energy', KeyL: 'lamp', KeyH: 'dock', KeyQ: 'window', KeyU: 'quick', KeyJ: 'best', KeyO: 'auto', KeyP: 'clouds', KeyN: 'log', KeyM: 'real', KeyC: 'sip', KeyV: 'refill', KeyB: 'clipboard', Enter: 'fire', KeyK: 'ack', KeyX: 'scramnow', Space: 'exp:play', Period: 'exp:nextframe', Comma: 'exp:prevframe', BracketRight: 'exp:forward', BracketLeft: 'exp:rewind' }
const FLY = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyF', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return
  if (e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLInputElement || (e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space')))) return
  if (e.code === 'Space') e.preventDefault()
  if (KEYS[e.code] && !e.repeat) act(KEYS[e.code])
  if (e.code === 'Escape') { if (!document.querySelector('dialog[open]')) { if (tour.on) tour.stop(); else goTo('room') } }
  if (e.code === 'KeyZ') { if (lean < 0.02) focus = room.main.mesh; leanGoal = leanGoal ? 0 : 1 }
  if (e.code === 'Equal' || e.code === 'NumpadAdd') closer(1.4); if (e.code === 'Minus' || e.code === 'NumpadSubtract') closer(1 / 1.4)
  if (FLY.includes(e.code)) { held.add(e.code); e.preventDefault(); if (active !== ROV) act('cam4') }
})
addEventListener('keyup', (e) => held.delete(e.code)); addEventListener('blur', () => held.clear())

const eye = new THREE.PerspectiveCamera(50, 1, 0.05, 20), ray = new THREE.Raycaster(), head = new THREE.Vector2(), headNow = new THREE.Vector2()
let focus: THREE.Mesh = room.main.mesh
/** Computers: how far the operator has turned their head by dragging (radians), and how far they have slid along the desk while close up (metres). */
const gaze = new THREE.Vector2(), slip = new THREE.Vector2(), slipNow = new THREE.Vector2(), gazeNow = new THREE.Vector2(); let across = 1
const lookBy = (dx: number, dy: number) => { if (leanGoal) slip.set(THREE.MathUtils.clamp(slip.x + dx, -1.6, 1.6), THREE.MathUtils.clamp(slip.y + dy, -0.7, 0.7)); else gaze.set(THREE.MathUtils.clamp(gaze.x + dx, -1.5, 1.5), THREE.MathUtils.clamp(gaze.y + dy, -0.6, 0.5)) }
const hitAll = (e: { clientX: number; clientY: number }) => { ray.setFromCamera(new THREE.Vector2(((e.clientX - view0.x) / view0.w) * 2 - 1, 1 - ((e.clientY - view0.y) / view0.h) * 2), eye); return ray.intersectObjects(room.pick, false)[0] }
const sectionAt = () => ray.intersectObjects(Object.entries(room.sections).filter(([k]) => !k.startsWith('dial') || /^(gauges|dial)/.test(place0)).map(([, m]) => m), false)[0]?.object // uses the ray hitAll just cast
type Grab = { id: string; x: number; y: number; moved: boolean; from: number; then?: () => void }
// two fingers zoom and pan the whole picture; so does the mouse wheel
let guiding = () => false, lastTick = 0, zoom = 1, pinch: { d: number; z: number; at: THREE.Vector2 } | null = null; const mid = new THREE.Vector2(0.5, 0.5), fingers = new Map<number, { x: number; y: number }>()
const spot = (x: number, y: number) => new THREE.Vector2((x - view0.x) / view0.w, (y - view0.y) / view0.h)
const hold = () => { const e = 0.5 / zoom; mid.set(THREE.MathUtils.clamp(mid.x, e, 1 - e), THREE.MathUtils.clamp(mid.y, e, 1 - e)) }
/** Zoom to z keeping the picture point `at` under the screen point `s`. */
const zoomTo = (z: number, at: THREE.Vector2, s: THREE.Vector2) => { zoom = THREE.MathUtils.clamp(z, 1, 6); mid.set(at.x - (s.x - 0.5) / zoom, at.y - (s.y - 0.5) / zoom); hold() }
const under = (s: THREE.Vector2) => new THREE.Vector2(mid.x + (s.x - 0.5) / zoom, mid.y + (s.y - 0.5) / zoom)
const pair = () => { const [a, b] = [...fingers.values()]; return { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), s: spot((a.x + b.x) / 2, (a.y + b.y) / 2) } }
let groanAt = 0; const t0 = () => performance.now() / 1000 // the building answers the knob before the field gets there
const grabs = new Map<number, Grab>()
canvas.addEventListener('pointerdown', (e) => {
  const touch = e.pointerType !== 'mouse'
  if (touch) { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.size === 2) { const { d, s } = pair(); pinch = { d, z: zoom, at: under(s) }; for (const id of ['fly', 'look'] as const) room.sticks[id].x = room.sticks[id].y = 0; grabs.clear(); return } if (fingers.size > 2) return }
  const h = hitAll(e), o = h?.object as THREE.Mesh | undefined
  const grab = (id: string, from = 0, then?: () => void) => { canvas.setPointerCapture(e.pointerId); grabs.set(e.pointerId, { id, x: e.clientX, y: e.clientY, moved: false, from, then }) }
  // on a touch screen things happen when the finger lifts, so a pinch never presses a button
  const run = (f: () => void) => { if (touch) grab('tap', turnGoal, f); else f() }
  if (gfx.phone && !leanGoal && !turnGoal && zoom < 1.7) { // from the seat everything is too small to work, so a tap zooms in
    const cam = room.small.findIndex((k) => k.mesh === o), m = sectionAt(), name = Object.keys(room.sections).find((k) => room.sections[k] === m)
    grab('head', 0, o === room.pane ? () => goTo('window') : cam >= 0 ? () => { act('cam' + cam); goTo('reactor') } : name ? () => goTo(name) : undefined); return
  }
  if (leanGoal && !focus.userData.section && o !== focus && !gfx.phone) { grab('head', 0, () => goTo('room')); return }
  if (!o) { // on a computer a click on any readout, gauge or label zooms in, and a click on nothing goes back out
    const m = gfx.phone || turnGoal ? undefined : sectionAt(), name = m && Object.keys(room.sections).find((k) => room.sections[k] === m)
    grab('head', turnGoal, gfx.phone || turnGoal ? undefined : name?.startsWith('dial') && name !== place0 ? () => goTo(name) : leanGoal ? () => goTo('room') : name ? () => goTo(name) : undefined); return
  }
  const pad = room.tabs.findIndex((d) => d.mesh === o)
  if (pad >= 0) { // the first tap leans in, further taps work the screen
    if (!leanGoal) { run(() => goTo(pad ? 'robot' : 'setup')); return }
    run(() => { const u = h!.uv!.x, v = 1 - h!.uv!.y, { pw, ph } = room.tabs[pad]
    if (pad === 0) left.tap(u, v, pw, ph, plant); else { const c = right.tap(u, v, pw, ph); if (c >= 0) act('cam' + c) }
    drawDesk() }); return
  }
  if (o === room.exp.mesh) {
    if (!leanGoal) { run(() => goTo('data')); return }
    const what = monitor.at(h!.uv!.x, 1 - h!.uv!.y, room.exp.pw, room.exp.ph)
    if (what?.startsWith('open:')) { grab(what); return }
    if (what === 'scrub') { grab('scrub'); monitor.scrub(h!.uv!.x, room.exp.pw, archive) } else if (what) run(() => { act('exp:' + what); drawDesk() }); else grab('back')
    drawDesk(); return
  }
  let id = o.userData.act as string | undefined
  if (o === room.main.mesh) id = 'screen'
  if (o === room.pane) id = 'head'
  const s = room.small.findIndex((k) => k.mesh === o); if (s >= 0) id = 'cam' + s
  if (!id) return
  grab(id, id.startsWith('knob:') ? toDial(id.slice(5) as Knob, plant.set[id.slice(5) as Knob]) : turnGoal)
  if (['fly', 'look', 'up', 'down'].includes(id)) { if (active !== ROV) act('cam4') } else if (id !== 'screen' && id !== 'head' && !id.startsWith('knob:')) { grabs.delete(e.pointerId); run(() => act(id!)) }
})
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') head.set(((e.clientX - view0.x) / view0.w) * 2 - 1, 1 - ((e.clientY - view0.y) / view0.h) * 2)
  if (fingers.has(e.pointerId)) { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pinch && fingers.size === 2) { const { d, s } = pair(); zoomTo((pinch.z * d) / pinch.d, pinch.at, s); return } }
  const g = grabs.get(e.pointerId)
  if (!g) { if (e.pointerType === 'mouse') { const o = hitAll(e)?.object; canvas.style.cursor = o?.userData.act?.startsWith?.('knob:') ? 'ns-resize' : o ? 'pointer' : leanGoal ? 'zoom-out' : !turnGoal && sectionAt() ? 'zoom-in' : 'grab' } return }
  const dx = e.clientX - g.x, dy = e.clientY - g.y
  if (Math.hypot(dx, dy) > 6) g.moved = true
  if (g.id === 'fly' || g.id === 'look') { const k = Math.max(1, Math.hypot(dx, dy) / 60); room.sticks[g.id].x = dx / 60 / k; room.sticks[g.id].y = dy / 60 / k }
  if (g.id.startsWith('knob:')) { const k = g.id.slice(5) as Knob; plant.change(k, fromDial(k, g.from + (dx - dy) / (e.shiftKey ? 1600 : 320))); const n = Math.round((dx - dy) / 16); if (n !== lastTick) { lastTick = n; sound.tick(); if (!plant.emergency && (k === 'B' || k === 'heat')) { const near = k === 'B' ? (plant.set.B - 14) / 21 : toDial('heat', plant.set.heat) > 0.93 ? 0.3 : 0; if (near > 0 && t0() > groanAt) { groanAt = t0() + 1.3 - Math.min(1, near); sound.groan(Math.min(1, near)); shake = Math.max(shake, 0.12 + 0.25 * Math.min(1, near)) } } } }
  if (g.id === 'scrub') { const h = hitAll(e); if (h?.object === room.exp.mesh) { monitor.scrub(h.uv!.x, room.exp.pw, archive); drawDesk() } }
  if (!gfx.phone && !turnGoal && g.moved && (g.id === 'head' || g.id === 'back')) { canvas.style.cursor = 'grabbing'; const s = leanGoal ? across / view0.w / zoom : 1.7 / view0.w / zoom; lookBy(-e.movementX * s, e.movementY * s) }
  else if (zoom > 1 && ['head', 'back', 'tap'].includes(g.id) && g.moved) { mid.x -= e.movementX / view0.w / zoom; mid.y -= e.movementY / view0.h / zoom; hold() }
  else if (g.id === 'head' && !leanGoal && Math.abs(dx) > 40) { turnGoal = dx > 0 ? 1 : 0; place0 = turnGoal ? 'window' : 'room' }
  if (g.id === 'screen' && active === ROV) { robot.yaw += e.movementX * 0.003; robot.pitch = THREE.MathUtils.clamp(robot.pitch + e.movementY * 0.003, -1.35, 1.35) }
})
canvas.addEventListener('wheel', (e) => { const id = hitAll(e)?.object.userData.act as string | undefined; e.preventDefault(); if (!id?.startsWith('knob:') || !leanGoal) { const s = spot(e.clientX, e.clientY); zoomTo(zoom * Math.exp(-e.deltaY * 0.0015), under(s), s); return } const k = id.slice(5) as Knob; plant.change(k, fromDial(k, toDial(k, plant.set[k]) - Math.sign(e.deltaY) * (e.shiftKey ? 0.002 : 0.01))) }, { passive: false })
const release = (e: PointerEvent) => {
  fingers.delete(e.pointerId); if (pinch) { if (!fingers.size) pinch = null; return }
  const g = grabs.get(e.pointerId); if (!g) return; grabs.delete(e.pointerId)
  if (g.id === 'fly' || g.id === 'look') room.sticks[g.id].x = room.sticks[g.id].y = 0
  if (!g.moved && e.type === 'pointerup') g.then?.()
  if (g.id === 'screen' && !g.moved && e.type === 'pointerup' && !(gfx.phone && leanGoal)) goTo(leanGoal ? 'room' : 'reactor')
  if (g.id.startsWith('open:') && !g.moved && e.type === 'pointerup') { const a = document.createElement('a'); a.href = g.id.slice(5); a.target = '_blank'; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove() }
  if (g.id === 'back' && !g.moved && !gfx.phone) goTo('room')
  if (g.id === 'head') refresh()
}
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release)

function flyRobot(dt: number) {
  const k = (c: string) => (held.has(c) ? 1 : 0), btn = (id: string) => ([...grabs.values()].some((g) => g.id === id) ? 1 : 0), { fly, look } = room.sticks
  const fx = fly.x + k('KeyD') - k('KeyA'), fy = fly.y + k('KeyS') - k('KeyW'), lx = look.x + k('ArrowRight') - k('ArrowLeft'), ly = look.y + k('ArrowDown') - k('ArrowUp')
  const up = btn('up') + k('KeyR'), down = btn('down') + k('KeyF')
  if ((fx || fy || lx || ly || up || down) && (turnGoal || (leanGoal && focus !== room.main.mesh && focus !== room.tabs[1].mesh))) goTo('fly') // always show what the robot sees
  robot.move = { x: fx, y: up - down, z: fy }; robot.look = { x: lx, y: ly }; robot.step(dt)
  if (up) pressed.set('up', 0.05); if (down) pressed.set('down', 0.05)
  const e = 1 - Math.exp(-dt * 18)
  for (const [s, x, y] of [[fly, fx, fy], [look, lx, ly]] as const) { s.group.rotation.y += (THREE.MathUtils.clamp(x, -1, 1) * 0.38 - s.group.rotation.y) * e; s.group.rotation.x += (THREE.MathUtils.clamp(y, -1, 1) * 0.38 - s.group.rotation.x) * e }
}
const smooth = (x: number) => x * x * (3 - 2 * x)
function place() { // the operator's eyes
  const asp = view0.w / view0.h, tall = asp < 1.25, w = room.WIN
  const seat = tall ? new THREE.Vector3(0, 1.62, 1.62) : new THREE.Vector3(0, 1.62, 1.24), aimAt = tall ? new THREE.Vector3(0, 1.22, -0.6) : new THREE.Vector3(0, 1.36, -0.7)
  const k = smooth(lean), t = smooth(turn), fov0 = tall ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.max(0.42 / asp, 0.4))) : 58, fov = THREE.MathUtils.lerp(fov0, tall ? 76 : 62, t)
  const { width: fw, height: fh } = (focus.geometry as THREE.PlaneGeometry).parameters, centre = focus.getWorldPosition(new THREE.Vector3())
  const need = Math.max(fh * 0.525, (fw * 0.523) / asp) / Math.tan(THREE.MathUtils.degToRad(fov / 2)), side = new THREE.Vector3(slipNow.x, slipNow.y, 0).applyQuaternion(focus.getWorldQuaternion(new THREE.Quaternion())); centre.add(side)
  const near = focus.getWorldDirection(new THREE.Vector3()).multiplyScalar(need).add(centre); across = 2 * need * Math.tan(THREE.MathUtils.degToRad(fov / 2)) * asp
  eye.position.copy(seat).lerp(near, k).lerp(new THREE.Vector3(-0.12, 1.6, 0.5), t)
  // turn through an arc rather than sliding, as a head does
  const d0 = aimAt.lerp(centre, k).sub(eye.position), d1 = new THREE.Vector3(w.x, w.y, w.z).sub(eye.position), a0 = Math.atan2(d0.x, -d0.z), a1 = Math.atan2(d1.x, -d1.z)
  const yaw = THREE.MathUtils.lerp(a0, a1, t) + (headNow.x * 0.09 + gazeNow.x * (1 - t)) * (1 - k), pitch = THREE.MathUtils.lerp(Math.atan2(d0.y, Math.hypot(d0.x, d0.z)), Math.atan2(d1.y, Math.hypot(d1.x, d1.z)), t) + (headNow.y * 0.04 + gazeNow.y * (1 - t)) * (1 - k)
  eye.translateX(0); eye.position.x += headNow.x * 0.07 * (1 - k) * (1 - t); eye.position.z -= headNow.x * 0.32 * t; eye.position.y += headNow.y * (0.03 + 0.12 * t) * (1 - k)
  eye.fov = fov; eye.aspect = asp; let z = zoom, my = mid.y
  if (guiding() && zoom < 1.001) { const free = THREE.MathUtils.clamp(($('tour').getBoundingClientRect().top - view0.y) / view0.h, 0.35, 1); z = 1 + (free - 1) * Math.max(lean, turn); my = 0.5 - (z / 2 - 0.5) / z } // keep what is being described clear of the caption
  if (Math.abs(z - 1) > 0.001) eye.setViewOffset(view0.w, view0.h, (mid.x - 0.5 / z) * view0.w, (my - 0.5 / z) * view0.h, view0.w / z, view0.h / z); else { eye.clearViewOffset(); eye.updateProjectionMatrix() } const jolt = Math.max(shake, tremble); if (jolt > 0 && !calm) { const T = performance.now() / 1000, a = (0.02 * jolt * jolt + 0.006 * jolt) * (1 - 0.72 * smooth(lean)); eye.position.x += a * Math.sin(T * 61); eye.position.y += a * Math.sin(T * 47 + 1) } eye.lookAt(eye.position.clone().add(new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)))); eye.updateMatrixWorld()
}
function size() {
  document.body.classList.toggle('phone', gfx.phone); const b = canvas.getBoundingClientRect(); Object.assign(view0, { x: b.x, y: b.y, w: Math.max(b.width, 1), h: Math.max(b.height, 1) })
  renderer.setPixelRatio(Math.min(devicePixelRatio, gfx.sharp) * (detail < 0.75 ? 0.8 : 1)); renderer.setSize(view0.w, view0.h, false)
  const w = Math.round(gfx.feed * detail); feed.c.setSize(w, Math.round(w / ASPECT))
  const pr = Math.min((gfx.feed * 1.34) / Math.max(view0.w, view0.h), renderer.getPixelRatio()) * detail; pane.c.setSize(Math.round(view0.w * pr), Math.round(view0.h * pr))
  pane.final.uniforms.uAspect.value = view0.w / view0.h; renderer.getDrawingBufferSize(room.paneMat.uniforms.uRes.value)
}
function applyGfx() {
  steps.main = q.has('steps') ? +q.get('steps')! : Math.max(12, Math.round(gfx.steps * detail)); steps.thumb = Math.min(44, Math.round(gfx.steps * 0.7))
  metalDetail(gfx.metal); for (const l of room.extra) l.visible = gfx.lights; envBase = gfx.lights ? 0.13 : 0.17; ions.setCount(gfx.ions)
  const th = gfx.feed >= 800 ? 400 : 256; for (const t of [hdr, ...thumbs]) t.setSize(th, Math.round(th / ASPECT))
  for (const p of [feed, pane]) { p.bloom.enabled = gfx.bloom; for (const t of [p.c.renderTarget1, p.c.renderTarget2]) if (t.samples !== gfx.msaa) { t.samples = gfx.msaa; t.dispose() } }
  if (hdr.samples !== gfx.msaa) { hdr.samples = gfx.msaa; hdr.dispose() } size(); refresh()
}
// ---- full auto: experiments run flat out in the background; watching one uses the real start-up and timing
const auto: Auto = new Auto((b) => { autos.draw(); if (b?.news.length && auto.on) { status.textContent = `Auto found a better design. ${b.news[0]}`; sound.found() } }, !still && !q.has('test'))
const autos = autoSheet(auto, (p) => { plant.watch(p); monitor.boot = true; monitor.page = 'shots'; monitor.big = 'now'; archive.picked = null; goTo('room'); status.textContent = `Starting up for ${about(p)}` })
const link: CloudLink = new CloudLink(auto, () => { clouds.draw(); autos.draw(); real.draw() }, !still && !blind), clouds = cloudSheet(link, auto), real = realSheet(link, () => plant.set, (t) => labBook.note(t))
const labBook: Logbook = new Logbook(archive, () => logs.draw(), (!still && !blind) || q.has('book')), logs = logSheet(labBook); archive.onremove = (s) => labBook.remove(s)
const best = bestSheet(() => plant.set, (p) => { plant.watch(p); monitor.boot = true; monitor.page = 'shots'; monitor.big = 'now'; archive.picked = null; goTo('room'); status.textContent = 'Starting up with the most realistic leaks' }, (t) => labBook.note(t))
const loud = () => { sound.volume = gfx.vol / 100; voice.volume = gfx.voice / 100 }; loud()
const sheet = settingsSheet(gfx, (k) => { loud(); if (k !== 'vol' && k !== 'voice' && k !== 'mood' && k !== 'suit') { detail = 1; applyGfx() } }); $('gear-key').addEventListener('click', sheet.open)
document.querySelectorAll('.share button').forEach((b) => b.addEventListener('click', () => ($('gfx') as HTMLDialogElement).close()))
$('manual-body').innerHTML = manual; const book = $('manual') as HTMLDialogElement; book.addEventListener('click', (e) => { if (e.target === book || (e.target as HTMLElement).dataset.close !== undefined) book.close() })
document.querySelectorAll<HTMLElement>('[data-open]').forEach((b) => b.addEventListener('click', () => { ($('gfx') as HTMLDialogElement).close(); const w = b.dataset.open; ($('auto') as HTMLDialogElement).close(); if (w === 'auto') act('auto'); else if (w === 'clouds') act('clouds'); else if (w === 'log' || w === 'real' || w === 'best') act(w); else if (w === 'settings') sheet.open(); else if (w === 'manual') book.showModal(); else tour.go(0) }))
for (const n of ['pointerup', 'click', 'keydown']) addEventListener(n, () => sound.wake(), true)

press($('alert-ok'), () => act('ack')); press($('alert-min'), () => { const m = $('alert').classList.toggle('min'); $('alert-min').textContent = m ? 'What happened' : 'Look around' })
press($('warn'), () => { warnShut = $('warn').dataset.k ?? ''; $('warn').hidden = true }); press($('meaning-key'), () => { const m = $('meaning').classList.toggle('min'); $('meaning-key').textContent = m ? 'More' : 'Hide' })

// ---- the spoken guide
/** Where a part of the desk, or a phone button, is on the screen right now. */
function boundsOf(what: string): DOMRect | null {
  if (gfx.phone && (what === 'quick' || what === 'fire')) return $('main-key').getBoundingClientRect()
  const m = what === 'pane' ? room.pane : room.buttons.get(what)?.cap ?? room.sections[what]; if (!m) return null
  m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox!, xs: number[] = [], ys: number[] = []
  for (let i = 0; i < 8; i++) { const v = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(m.matrixWorld).project(eye); if (v.z > 1) return null; xs.push(view0.x + ((v.x + 1) / 2) * view0.w); ys.push(view0.y + ((1 - v.y) / 2) * view0.h) }
  const cl = (v: number, a: number, z: number) => Math.min(z, Math.max(a, v)), x0 = cl(Math.min(...xs), view0.x + 8, view0.x + view0.w), x1 = cl(Math.max(...xs), view0.x, view0.x + view0.w - 8), y0 = cl(Math.min(...ys), 8, view0.h), y1 = cl(Math.max(...ys), 0, view0.h - 8)
  return x1 - x0 < 8 || y1 - y0 < 8 ? null : new DOMRect(x0, y0, x1 - x0, y1 - y0)
}
const tour: Tour = new Tour({
  view: (v) => goTo(v === 'start' ? 'room' : gfx.phone && v === 'keys' ? 'room' : v), ring: boundsOf, duck: (on) => { sound.duck = on ? 0.3 : 1 }, voice: () => (party.muted ? 0 : gfx.voice / 100),
  met: (w) => (w === 'ready' ? !plant.next : w === 'fired' ? plant.running : !plant.running),
  enter: (id) => { if (id === '05') { plant.load(0); left.tab = 0 } if (id === '07' && !plant.running) plant.standDown(); if (id === '08' && plant.next && !plant.running) plant.quickStart(); if (id === '11') monitor.big = 'now'; if (id === '12') { monitor.big = 'list'; monitor.page = 'shots' } if (id === '13') right.tab = 0; refresh() },
})
guiding = () => tour.on; new ResizeObserver(size).observe(canvas); addEventListener('resize', size)

let osdAge = 0, deskAge = 0, tick = 0, thumbAt = 0
function frame(t: number, dt: number) {
  uniforms.uTime.value = t; feed.final.uniforms.uTime.value = pane.final.uniforms.uTime.value = t
  plant.step(dt); follow(dt, t); party.step(dt); uniforms.uPower.value = level * (1 + 0.035 * Math.sin(t * 5.1) * Math.sin(t * 2.3))
  flyRobot(dt); mood(dt, t)
  model.position.copy(robot.pos); model.quaternion.copy(robot.quat)
  const f = new THREE.Vector3(0, 0.02, -0.06).applyQuaternion(model.quaternion).add(robot.pos); headlamp.set(f.x, f.y, f.z, robot.lamp ? 0.045 : 0)
  breakUp = Math.max(0, breakUp - dt * 2.8); lampTest = Math.max(0, lampTest - dt)
  room.main.mat.uniforms.uBreak.value = breakUp; room.rov.material.uniforms.uBreak.value = breakUp; room.rov.material.uniforms.uTime.value = t; for (const s of [room.main, ...room.small]) s.mat.uniforms.uTime.value = t
  room.glow.intensity = 0.12 + 0.63 * level; room.spill.intensity = 9 * level; if (wrecked) { room.spill.intensity = 7 + 2 * Math.sin(t * 3.1); room.spill.color.setHex(0xff5a20) } else room.spill.color.setHex(0xff5a9a); room.paneMat.uniforms.uGlow.value.setRGB(level, 0.3 * level, 0.6 * level)
  room.cover.rotation.x += ((coverOpen ? -1.9 : 0) - room.cover.rotation.x) * (1 - Math.exp(-dt * 12))
  for (const [id, b] of room.buttons) { const p = (pressed.get(id) ?? 0) - dt; pressed.set(id, p); b.cap.position.z = b.z - (p > 0 ? 0.007 : 0) }
  lean += Math.sign(leanGoal - lean) * Math.min(Math.abs(leanGoal - lean), dt * 2.2); turn += Math.sign(turnGoal - turn) * Math.min(Math.abs(turnGoal - turn), dt * 1.5); headNow.lerp(head, 1 - Math.exp(-dt * 5)); slipNow.lerp(slip, 1 - Math.exp(-dt * 12)); gazeNow.lerp(gaze, 1 - Math.exp(-dt * 12))
  heat(dt, t); place(); look(); coffee.step(dt, t, eye); labBook.step(dt, plant.set)
  if (sees(room.main.mesh) && (osdAge += dt) > (active === ROV ? 0.12 : 0.25)) { osdAge = 0; drawOsd() }
  if ((deskAge += dt) > (gfx.phone ? 0.4 : 0.2)) { deskAge = 0; drawDesk() }
  tour.frame(); sound.step(t, { pumps: plant.sw.pumps ? Math.min(1, 0.1 + (5 - Math.log10(plant.pressure)) / 9) : 0, cryo: plant.sw.cryo, charge: plant.charge, field: view.live ? plant.field : view.r?.field ?? 0, heaters: plant.sw.heaters, plasma: view.plasma && !plant.paused ? level : 0, heat: Math.min(1, (view.r?.now.T ?? 0) / 32), robot: active === ROV ? Math.hypot(robot.move.x, robot.move.y, robot.move.z) : 0, alarm: [...plant.lit.values()].includes('new'), leak: plant.emergency && plant.emergency.id !== 'melt' ? (glass.broken ? 1 : 0.4) : 0, siren: plant.emergency ? (plant.emergency.silenced ? 0.45 : 1) : 0, danger: plant.danger, suit: suited, muted: party.muted, mood: gfx.mood, where: (turnGoal ? 'window' : active === ROV && (place0 === 'reactor' || place0 === 'robot') ? 'robot' : 'desk') as Where })
  drawDials(); if (blind) { room.scene.updateMatrixWorld(); return }
  if (turn < 0.95) { if (gfx.thumbs && t - thumbAt > gfx.thumbs) { const n = [0, 1, 2, 3].map((k) => (tick + k) % 4).find((k) => sees(room.small[k].mesh)); if (n !== undefined) { drawThumb(n); tick = n + 1; thumbAt = t } } if ((sees(room.main.mesh) && (lean < 0.95 || focus === room.main.mesh || focus.userData.section)) || (focus === room.tabs[1].mesh && lean > 0.1 && right.tab === 0)) drawMain() }
  if (turn > 0.02) drawWindow()
  renderer.render(room.scene, eye)
}
room.scene.updateMatrixWorld(true); place(); applyGfx(); drawDesk(true)
if (matchMedia('(pointer: coarse)').matches) for (const n of ['gesturestart', 'dblclick']) document.addEventListener(n, (e) => e.preventDefault())
if (q.has('test')) Object.assign(window, { __desk: { real, best, look: () => [place0, gaze.x, slip.x], coffee, link, labBook, auto, tour, sound, voice, mood: () => ({ shake, wrecked, beacon: room.beacon.intensity, key: room.lamps.key.intensity, crack: room.paneMat.uniforms.uCrack.value, feed: room.rov.visible, danger: plant.danger, tremble, cracked, dread: +$('dread').style.opacity, wallK, melt: uniforms.uMelt.value, suited, warn: $('warn').hidden ? '' : $('warn').textContent, meaning: $('meaning').hidden ? '' : $('meaning').textContent }), gfx, zoom: () => zoom, where: () => place0, frameNow: () => frame(performance.now() / 1000, 0.03), room, act, plant, archive, ions, party, monitor, research, robot, state: () => ({ active, x: robot.pos.x, yaw: robot.yaw, ions: ions.alive, on: ions.on, sample: ions.sample, status: plant.status.join('|'), sw: Object.values(plant.sw).map(Number).join(''), field: plant.field, set: plant.set, T: view.r?.now.T, t: view.r?.t, net: view.r?.now.net, verdict: view.shot?.verdict, number: view.shot?.id, shots: archive.shots.length, live: view.live, pos: archive.pos, playing: archive.playing, speed: archive.speed, seed: ions.set.seed, saved: archive.saved, running: plant.running, alarms: [...plant.lit].join(' '), turn, lean, left: left.tab, right: right.tab, coverOpen, slow: view.r?.slow, ionSlow: stats.slow }), at: (id: string) => { const o = id === 'pad0' ? room.tabs[0].mesh : id === 'pad1' ? room.tabs[1].mesh : id === 'main' ? room.main.mesh : id === 'exp' ? room.exp.mesh : room.pick.find((p) => p.userData.act === id)!; const v = o.getWorldPosition(new THREE.Vector3()).project(eye); return [((v.x + 1) / 2) * view0.w + view0.x, ((1 - v.y) / 2) * view0.h + view0.y] } } })
if (still) { // one frame for a picture: ?still&fire=2&wait=0.5&press=a,b&pad=0&look
  if (q.has('fire')) { plant.load(+q.get('fire')!); plant.quickStart(); plant.fire(true) }
  ;(q.get('press') ?? '').split(',').filter(Boolean).forEach(act); breakUp = 0
  if (q.has('pad')) { focus = room.tabs[+q.get('pad')!].mesh; lean = leanGoal = 1 } if (q.has('lean')) lean = leanGoal = 1
  if (q.has('exp')) { focus = room.exp.mesh; lean = leanGoal = 1 }
  if (q.has('go')) { goTo(q.get('go')!); lean = leanGoal; turn = turnGoal } if (q.has('gaze')) { const [x, y] = q.get('gaze')!.split(',').map(Number); lookBy(x, y); slipNow.copy(slip); gazeNow.copy(gaze) } if (q.has('big')) monitor.big = q.get('big') as typeof monitor.big
  if (q.has('tour')) { tour.go(+q.get('tour')!); lean = leanGoal; turn = turnGoal; place() }
  if (q.has('zoom')) zoomTo(+q.get('zoom')!, new THREE.Vector2(0.5, 0.5), new THREE.Vector2(0.5, 0.5))
  if (q.has('boot')) { plant.startUp(); monitor.boot = true; for (let i = 0; i < +q.get('boot')! * 10; i++) plant.step(0.1) }
  if (q.has('boom')) { const f = q.get('boom'); plant.quickStart(); plant.step(0.1); if (f === 'explode') { plant.override(); plant.change('B', 42); for (let i = 0; i < 400; i++) plant.step(0.1) } else { plant.toggle('cryo'); for (let i = 0; i < (f === 'warm' ? 50 : 200); i++) plant.step(0.1) } mood(4, 3); mood(0.35, 3); if (glass.broken) { glass.burst(); for (let i = 0; i < 9; i++) glass.step(0.03, 3) } dip = shake = flash = 0; refresh() }
  if (q.has('auto')) { autos.open(); autos.tab(q.get('auto') === 'log' ? 'log' : 'best') }
  if (q.has('push')) { plant.quickStart(); plant.override(); plant.change('B', +q.get('push')!); plant.quickStart(); for (let i = 0; i < 12; i++) { plant.step(0.05); mood(0.4, 3) } }
  if (q.has('hot')) { plant.seal(); plant.change('heat', +q.get('hot')! * 1e6); plant.quickStart(); plant.fire(true) }
  if (q.has('clouds')) clouds.open()
  if (q.has('real')) { real.open(); if (q.get('real') === 'run') real.run(plant.set, 'the settings on the desk') }
  if (q.has('best')) { best.open(); if (q.get('best') === 'run') best.run() }
  if (q.has('log')) setTimeout(logs.open, 250)
  if (q.has('sip')) { place(); coffee.sip(); coffee.step(+q.get('sip')!, 3, eye) }
  if (q.has('risk')) { plant.load(4); plant.quickStart() }
  if (q.has('research')) monitor.page = 'research'
  if (q.has('look')) turn = turnGoal = 1
  if (q.has('tab')) { left.tab = +q.get('tab')!; right.tab = +q.get('tab')! }
  const shoot = () => { follow(0, 9); if (q.has('wallk')) { plant.hurt.T = +q.get('wallk')!; plant.hurt.melted = +(q.get('melt') ?? 0) / 1000 } if (plant.win) { party.start(true); party.step(3.6) } level = view.plasma ? 1 : 0; frame(3.7, 0); drawDesk(true); drawOsd(); for (let i = 0; i < 4; i++) drawThumb(i); if (turn) drawWindow(); renderer.render(room.scene, eye); document.title = 'ready' }
  let n = 0; const wait = +(q.get('wait') ?? 5), go = () => { if (q.has('fire') || q.has('hot') || q.has('risk')) { plant.step(0.1); follow(0, n * 0.1) } if (n++ < Math.max(wait, 12)) setTimeout(go, 30); else shoot() }; go()
} else if (blind) { if (q.has('hello') && !seenGuide()) tour.hello(); let t = 0; setInterval(() => frame((t += 0.05), 0.05), 20) } else {
  if (!seenGuide()) tour.hello()
  let last = performance.now(), slow = 0, n = -20, shown = 0
  renderer.setAnimationLoop((now) => {
    if (now - last < 1000 / gfx.fps - 4) return
    const real = (now - last) / 1000; last = now; frame(now / 1000, Math.min(real, 0.1))
    if (n >= 0) slow += real
    if (++n === 30) { // every 30 frames: report the speed, and ease off if it is falling behind
      const ms = (slow / n) * 1000; shown = 1000 / ms; sheet.fps(`${shown.toFixed(0)} frames a second${detail < 0.99 ? `, eased to ${(detail * 100).toFixed(0)}%` : ''}`)
      if (gfx.auto && ms > (1000 / gfx.fps) * 1.35 && ms < 1500 && !document.hidden && detail > 0.4) { detail *= 0.84; steps.main = Math.max(12, Math.round(gfx.steps * detail)); size() } slow = 0; n = 0 }
  })
}
