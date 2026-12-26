import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three/webgpu'
import type { World } from '../world/world'
import type { Line } from './rules/moorings'
import type { Raft } from './rules/raft'

const { lerp } = MathUtils
const UP = new Vector3(0, 1, 0)
const SIDE = new Vector3(1, 0, 0)
const ONE = new Vector3(1, 1, 1)
const P = new Vector3()
const Q = new Quaternion()
const F = new Quaternion()
const T = new Quaternion()
const AXIS = new Vector3()

export class Afloat {
  time = 0
  #world: World

  constructor(world: World) {
    this.#world = world
  }

  level(x: number, z: number) {
    return this.#world.physics.water.height(x, z)
  }

  toy(line: Line, sits: number, dt: number, out: Matrix4, size: Vector3 = ONE) {
    const { pose } = this.#world.physics.dynamics
    const s = line.index * 7
    P.set(pose[s], pose[s + 1], pose[s + 2])
    Q.set(pose[s + 3], pose[s + 4], pose[s + 5], pose[s + 6])
    line.blend = line.near ? Math.min(1, line.blend + dt * 2.5) : Math.max(0, line.blend - dt * 2.5)
    if (line.blend < 1) {
      const phase = line.index * 1.73
      const yaw = Math.atan2(2 * (Q.w * Q.y + Q.x * Q.z), 1 - 2 * (Q.y * Q.y + Q.x * Q.x))
      const level = this.level(P.x, P.z) + sits
      AXIS.set(Math.sin(phase), 0, Math.cos(phase))
      F.setFromAxisAngle(AXIS, Math.sin(this.time * 1.25 + phase) * 0.055)
      F.multiply(T.setFromAxisAngle(UP, yaw))
      Q.slerp(F, 1 - line.blend)
      P.y = lerp(level, P.y, line.blend)
    }
    return out.compose(P, Q, size)
  }

  raft(raft: Raft, x: number, z: number, yaw: number, heave: number, out: Matrix4, size: Vector3 = ONE) {
    const { seen } = raft
    if (raft.active) return out.compose(P.set(seen.x, seen.y, seen.z), Q.set(seen.qx, seen.qy, seen.qz, seen.qw).normalize(), size)
    return out.compose(P.set(x, this.level(x, z) * heave, z), Q.setFromAxisAngle(UP, yaw), size)
  }
}

const TIP = 1.25

export const GLOW = 0.15

export const aimed = (at: Vector3, yaw: number, eye: Vector3, out: Quaternion) => {
  const vx = at.x - eye.x
  const vz = at.z - eye.z
  const far = Math.sqrt(vx * vx + vz * vz) || 1
  const away = (-Math.sin(yaw) * vx - Math.cos(yaw) * vz) / far
  return out.setFromAxisAngle(UP, yaw).multiply(T.setFromAxisAngle(SIDE, away * TIP))
}

export class Bounce {
  value: number
  speed = 0
  goal: number
  #stiff: number
  #loose: number

  constructor(stiff: number, loose: number, goal = 0) {
    this.value = this.goal = goal
    this.#stiff = stiff * stiff
    this.#loose = 2 * stiff * loose
  }

  step(dt: number) {
    const parts = dt > 1 / 45 ? 2 : 1
    const part = dt / parts
    for (let i = 0; i < parts; i++) {
      this.speed += ((this.goal - this.value) * this.#stiff - this.speed * this.#loose) * part
      this.value += this.speed * part
    }
    return this.value
  }
}

