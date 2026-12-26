import type { RigidBody } from '@dimforge/rapier3d-compat'
import { GROUPS } from '../../physics/groups.ts'
import { PACE } from '../../physics/pace.ts'
import { describeShape, type ShapeSpec } from '../../physics/shapes.ts'
import type { Physics, PhysicsPart } from '../../physics/world.ts'

export type RaftPart = ShapeSpec & { at?: ArrayLike<number>; quat?: ArrayLike<number> }

export interface RaftFeel {
  spread: number
  heave?: number
  tilt?: number
  quick?: number
  friction?: number
  restitution?: number
}

const SPOTS = [[1, 0], [-1, 0], [0, 1], [0, -1]]

export class Raft implements PhysicsPart {
  x = 0
  z = 0
  yaw = 0
  y = 0
  level = 0
  active = false
  readonly seen = { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 }
  #physics: Physics
  #body: RigidBody
  #feel: Required<RaftFeel>
  #tilts = [0, 0]
  #speeds = [0, 0, 0]
  #was = new Float64Array(5)
  #now = new Float64Array(5)
  #detach: () => void
  #at = { x: 0, y: 0, z: 0 }
  #turn = { x: 0, y: 0, z: 0, w: 1 }

  constructor(physics: Physics, parts: RaftPart[], feel: RaftFeel) {
    this.#physics = physics
    this.#feel = { heave: 0.8, tilt: 0.55, quick: 5, friction: 0.9, restitution: 0.05, ...feel }
    const { R, world } = physics
    this.#body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased())
    for (const part of parts) {
      const desc = describeShape(R, part).setFriction(this.#feel.friction).setRestitution(this.#feel.restitution).setCollisionGroups(GROUPS.static)
      if (part.at) desc.setTranslation(part.at[0], part.at[1], part.at[2])
      if (part.quat) desc.setRotation({ x: part.quat[0], y: part.quat[1], z: part.quat[2], w: part.quat[3] })
      world.createCollider(desc, this.#body)
    }
    this.#body.setEnabled(false)
    this.#detach = physics.attach(this)
  }

  moor(x: number, z: number, yaw = 0) {
    if (this.active && this.x === x && this.z === z) return
    this.x = x
    this.z = z
    this.yaw = yaw
    const { water } = this.#physics
    this.level = water.still(x, z)
    if (!(this.level > -1e6)) this.level = 0
    this.y = (water.height(x, z) - this.level) * this.#feel.heave
    this.#tilts.fill(0)
    this.#speeds.fill(0)
    this.active = true
    this.#store()
    this.#was.set(this.#now)
    this.#body.setEnabled(true)
    this.#body.setTranslation(this.#at, true)
    this.#body.setRotation(this.#turn, true)
    this.frame(1)
  }

  rest() {
    if (!this.active) return
    this.active = false
    this.#body.setEnabled(false)
  }

  nudge(force: number) {
    this.#speeds[0] -= force
  }

  before(dt: number) {
    if (!this.active) return
    const real = dt / PACE
    const { x, z } = this
    const { water } = this.#physics
    const { spread, heave, tilt, quick } = this.#feel
    let mean = 0
    let along = 0
    let aside = 0
    for (const [ox, oz] of SPOTS) {
      const rise = water.height(x + ox * spread, z + oz * spread) - this.level
      mean += rise / 4
      along += (rise * ox) / 2
      aside += (rise * oz) / 2
    }
    const speeds = this.#speeds
    const tilts = this.#tilts
    const stiff = quick * quick
    const damp = quick * 1.3
    speeds[0] += ((mean * heave - this.y) * stiff - speeds[0] * damp) * real
    speeds[1] += (((along / spread) * tilt - tilts[0]) * stiff - speeds[1] * damp) * real
    speeds[2] += (((aside / spread) * tilt - tilts[1]) * stiff - speeds[2] * damp) * real
    this.y += speeds[0] * real
    tilts[0] += speeds[1] * real
    tilts[1] += speeds[2] * real
    this.#store()
    this.#body.setNextKinematicTranslation(this.#at)
    this.#body.setNextKinematicRotation(this.#turn)
  }

  frame(alpha: number) {
    if (!this.active) return
    const a = this.#was
    const b = this.#now
    const { seen } = this
    seen.x = this.x
    seen.z = this.z
    seen.y = this.level + a[0] + (b[0] - a[0]) * alpha
    seen.qx = a[1] + (b[1] - a[1]) * alpha
    seen.qy = a[2] + (b[2] - a[2]) * alpha
    seen.qz = a[3] + (b[3] - a[3]) * alpha
    seen.qw = a[4] + (b[4] - a[4]) * alpha
  }

  dispose() {
    this.#detach()
    this.#physics.world.removeRigidBody(this.#body)
  }

  #store() {
    this.#was.set(this.#now)
    const at = this.#at
    const turn = this.#turn
    at.x = this.x
    at.y = this.level + this.y
    at.z = this.z
    const rx = -this.#tilts[1] / 2
    const rz = this.#tilts[0] / 2
    const sy = Math.sin(this.yaw / 2)
    const cy = Math.cos(this.yaw / 2)
    const size = 1 / Math.sqrt(1 + rx * rx + rz * rz)
    turn.x = (rx * cy - rz * sy) * size
    turn.y = sy * size
    turn.z = (rz * cy + rx * sy) * size
    turn.w = cy * size
    const now = this.#now
    now[0] = this.y
    now[1] = turn.x
    now[2] = turn.y
    now[3] = turn.z
    now[4] = turn.w
  }
}
