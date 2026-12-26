// Flies the inspection robot. Vessel radius = 1 scene unit; the plasma is always drawn at 0.4 units, so `cm` holds the scale.
import * as THREE from 'three'
import { PLASMA } from '../view/reactor'
const KEEP_OUT = 0.11, WALL = 0.86
export const END = 4.3

export class Robot {
  pos = new THREE.Vector3(0.62, -0.5, -0.42); vel = new THREE.Vector3(); yaw = 1.95; pitch = 0.3
  move = { x: 0, y: 0, z: 0 }; look = { x: 0, y: 0 }; lamp = true; cm = 16.5
  dock() { this.pos.set(0.62, -0.5, -0.42); this.vel.set(0, 0, 0); this.yaw = 1.95; this.pitch = 0.3 }
  get quat() { return new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ')) }
  step(dt: number) {
    this.yaw -= this.look.x * dt * 1.5
    this.pitch = THREE.MathUtils.clamp(this.pitch - this.look.y * dt * 1.2, -1.35, 1.35)
    const push = new THREE.Vector3(this.move.x, 0, this.move.z).applyQuaternion(this.quat); push.y += this.move.y
    this.vel.addScaledVector(push, dt * 1.5).multiplyScalar(Math.exp(-dt * 2.4))
    this.pos.addScaledVector(this.vel, dt)
    // stay clear of the wall, the end rings and the plasma
    const p = this.pos, r = Math.hypot(p.y, p.z)
    if (r > WALL) { p.y *= WALL / r; p.z *= WALL / r; this.vel.multiplyScalar(0.6) }
    if (Math.abs(p.x) > END) { p.x = Math.sign(p.x) * END; this.vel.x *= -0.2 }
    const a = PLASMA.radius + KEEP_OUT, b = PLASMA.half + KEEP_OUT, rho = Math.hypot(r / a, p.x / b)
    if (rho < 1) { const k = 1 / Math.max(rho, 0.05); p.multiplyScalar(k); this.vel.multiplyScalar(0.5) }
  }
  /** Straight-line gaps in cm (plasma gap measured outward from the axis). */
  gaps() {
    const r = Math.hypot(this.pos.y, this.pos.z), u = this.pos.x / PLASMA.half
    const edge = Math.abs(u) < 1 ? PLASMA.radius * Math.sqrt(1 - u * u) : 0
    return { plasma: (r - edge) * this.cm, wall: (1 - 0.025 - r) * this.cm }
  }
}
