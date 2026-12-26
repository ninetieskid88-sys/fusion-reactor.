import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { buildReactor } from './view/reactor'
import { FINAL_F } from './view/glsl'
import './style.css'

const q = new URLSearchParams(location.search), still = q.has('still')
const canvas = document.querySelector('canvas')!
let renderer: THREE.WebGLRenderer
try { renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' }) }
catch (e) { document.getElementById('mode')!.textContent = 'This browser has 3D graphics (WebGL) turned off, so the reactor cannot be drawn.'; throw e }
renderer.outputColorSpace = THREE.LinearSRGBColorSpace
const { scene, uniforms, ions } = buildReactor()
const cam = new THREE.PerspectiveCamera(80, 1, 0.02, 30)
const orbit = new OrbitControls(cam, canvas); orbit.enableDamping = true; orbit.enablePan = false
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }))
composer.addPass(new RenderPass(scene, cam))
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.24, 0.65, 0.95); composer.addPass(bloom)
const final = new ShaderPass(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAspect: { value: 1 }, uBarrel: { value: 0.12 } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: FINAL_F }))
composer.addPass(final)

type View = { p: number[]; t: number[]; fov: number }
const VIEWS: Record<string, View> = {
  vessel: { p: [-1.42, 0.4, 0.74], t: [0.22, -0.1, -0.22], fov: 88 },
  side: { p: [0, 0.1, 0.93], t: [0, -0.02, 0], fov: 100 },
  window: { p: [0.3, 0.13, 2.42], t: [0, 0, 0.9], fov: 54 },
  axis: { p: [-2.45, 0.42, 0.3], t: [0.6, -0.12, -0.05], fov: 78 },
}
let goal: View | null = null
const tight = () => (innerWidth / innerHeight < 1 ? 1.22 : 1)
function snap(v: View) { cam.position.fromArray(v.p); orbit.target.fromArray(v.t); cam.fov = Math.min(v.fov * tight(), 110); cam.updateProjectionMatrix() }
function pick(name: string, instant = false) {
  document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.view === name)))
  if (instant) snap(VIEWS[name]); else goal = VIEWS[name]
}
let quality = Math.min(devicePixelRatio, 1.5)
function size() {
  const w = innerWidth, h = innerHeight
  renderer.setPixelRatio(quality); renderer.setSize(w, h, false); composer.setPixelRatio(quality); composer.setSize(w, h)
  cam.aspect = w / h; cam.updateProjectionMatrix(); final.uniforms.uAspect.value = w / h
}
addEventListener('resize', size); size()
canvas.addEventListener('pointerdown', () => (goal = null))
document.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => b.addEventListener('click', () => pick(b.dataset.view!)))
const toggle = (id: string, f: (on: boolean) => void) => { const b = document.getElementById(id)!; b.addEventListener('click', () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); f(on) }) }
toggle('ions', (on) => (ions.visible = on))
toggle('diag', (on) => { uniforms.uDiag.value = on ? 1 : 0; uniforms.uGlow.value.set(...(on ? [1, 0.36, 0.12] : [1, 0.09, 0.4]) as [number, number, number]); document.getElementById('mode')!.textContent = on ? 'Diagnostic view: colour shows temperature' : 'True view: the hot core is nearly clear' })
document.getElementById('turb')!.addEventListener('input', (e) => (uniforms.uTurb.value = +(e.target as HTMLInputElement).value))
pick(q.get('view') ?? 'vessel', true)
if (q.has('diag')) document.getElementById('diag')!.click()
if (q.has('steps')) uniforms.uSteps.value = +q.get('steps')!

function draw(t: number) {
  uniforms.uTime.value = t; final.uniforms.uTime.value = t
  uniforms.uPower.value = 1 + 0.035 * Math.sin(t * 5.1) * Math.sin(t * 2.3)
  cam.updateMatrixWorld(); uniforms.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
  composer.render()
}
if (still) { document.body.classList.toggle('bare', q.has('bare')); orbit.update(); draw(3.7); document.title = 'ready' }
else {
  let last = performance.now(), slow = 0, n = 0
  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - last) / 1000, 0.1); last = now
    if (goal) {
      const k = 1 - Math.exp(-dt * 2.6)
      cam.position.lerp(new THREE.Vector3().fromArray(goal.p), k); orbit.target.lerp(new THREE.Vector3().fromArray(goal.t), k)
      cam.fov += (Math.min(goal.fov * tight(), 110) - cam.fov) * k; cam.updateProjectionMatrix()
      if (cam.position.distanceTo(new THREE.Vector3().fromArray(goal.p)) < 0.004) goal = null
    }
    orbit.update(); draw(now / 1000)
    // drop detail before frame rate suffers
    slow += dt; if (++n === 40) { const ms = (slow / n) * 1000; if (ms > 24 && uniforms.uSteps.value > 32) uniforms.uSteps.value -= 14; else if (ms > 24 && quality > 0.6) { quality *= 0.82; size() } slow = 0; n = 0 }
  })
}
