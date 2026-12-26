import { GROUPS } from '../../physics/groups.ts'
import { quat, vec } from '../../physics/math.ts'
import { PACE } from '../../physics/pace.ts'
import { describeShape, rotationOf, type DynamicPart, type DynamicSpec } from '../../physics/shapes.ts'
import type { Physics, PhysicsPart } from '../../physics/world.ts'

export interface Anchor {
  slack?: number
  pull?: number
  calm?: number
  reach?: number
  upright?: number
  sway?: number
  turn?: number
}

export interface Line extends Required<Anchor> {
  index: number
  x: number
  z: number
  yaw: number
  near: boolean
  blend: number
  jolt: number
  vx: number
  vz: number
}

const NEAR = 62
const LOOKS = 0.2
const LOST = 1.5
const CLEAR = 78

export class Moorings implements PhysicsPart {
  readonly lines: Line[] = []
  #physics: Physics
  #near: Line[] = []
  #wait = 0
  #detach: () => void
  #p = vec()
  #v = vec()
  #w = vec()
  #q = quat()

  constructor(physics: Physics) {
    this.#physics = physics
    this.#detach = physics.attach(this)
  }

  add(spec: DynamicSpec, anchor: Anchor = {}, crown: readonly DynamicPart[] = []) {
    const { R, world, dynamics } = this.#physics
    const [index] = this.#physics.addDynamics([spec])
    for (const part of crown) {
      const desc = describeShape(R, part, true)
        .setDensity(0)
        .setFriction(spec.friction ?? 0.3)
        .setRestitution(spec.restitution ?? 0.5)
        .setRestitutionCombineRule(R.CoefficientCombineRule.Max)
        .setCollisionGroups(GROUPS.light)
      if (part.at) desc.setTranslation(part.at[0], part.at[1], part.at[2])
      desc.setRotation(rotationOf(part, quat()))
      world.createCollider(desc, dynamics.bodies[index])
    }
    const line: Line = { slack: 0, pull: 1.5, calm: 0.5, reach: 9, upright: 4, sway: 0.14, turn: 0, ...anchor, index, x: spec.at[0], z: spec.at[2], yaw: spec.yaw ?? 0, near: false, blend: 0, jolt: 0, vx: 0, vz: 0 }
    this.lines.push(line)
    this.#wait = 0
    return line
  }

  get awake() {
    return this.#near.length
  }

  before(dt: number) {
    const real = dt / PACE
    this.#wait -= real
    if (this.#wait <= 0) this.#look()
    for (const line of this.#near) this.#hold(line, dt)
  }

  dispose() {
    this.#detach()
    const { bodies } = this.#physics.dynamics
    for (const { index } of this.lines) bodies[index].setEnabled(false)
    this.#near.length = 0
    this.lines.length = 0
  }

  #look() {
    this.#wait = LOOKS
    const { dynamics, focus } = this.#physics
    const near = this.#near
    near.length = 0
    for (const line of this.lines) {
      const { index } = line
      const s = index * 7
      const dx = dynamics.pose[s] - focus.x
      const dz = dynamics.pose[s + 2] - focus.z
      line.near = dx * dx + dz * dz < NEAR * NEAR && !dynamics.off(index)
      if (line.near) {
        const body = dynamics.bodies[index]
        if (!body.isEnabled()) continue
        if (body.isSleeping()) {
          body.wakeUp()
          line.vx = line.vz = 0
        }
        near.push(line)
      } else if (dynamics.strayed(index) > LOST && dynamics.clearOf(index, CLEAR)) dynamics.restore(index)
    }
  }

  #hold(line: Line, dt: number) {
    const body = this.#physics.dynamics.bodies[line.index]
    const p = body.translation(this.#p)
    const v = body.linvel(this.#v)
    const dx = line.x - p.x
    const dz = line.z - p.z
    const away = Math.sqrt(dx * dx + dz * dz)
    const over = away - line.slack
    const calm = Math.max(0, 1 - (line.calm / PACE) * dt)
    line.jolt = Math.max(line.jolt, Math.hypot(v.x - line.vx, v.z - line.vz) * PACE)
    if (over > 0) {
      const push = (Math.min(line.reach, over) * (line.pull / PACE) ** 2 * dt) / away
      v.x = v.x * calm + dx * push
      v.z = v.z * calm + dz * push
      body.setLinvel(v, true)
    }
    line.vx = v.x
    line.vz = v.z
    if (line.upright <= 0) return
    const q = body.rotation(this.#q)
    const w = body.angvel(this.#w)
    const ux = 2 * (q.x * q.y - q.w * q.z)
    const uy = 1 - 2 * (q.x * q.x + q.z * q.z)
    const uz = 2 * (q.y * q.z + q.w * q.x)
    const lean = Math.sqrt(ux * ux + uz * uz)
    const size = lean < 1e-4 ? 0 : (uy < 0 ? 1.4 : Math.min(1, lean) + (1 - uy) * 0.4) / lean
    const rate = line.upright / PACE
    const stiff = rate * rate * size * dt
    const damp = Math.max(0, 1 - 2 * line.sway * rate * dt)
    w.x = w.x * damp - uz * stiff
    w.z = w.z * damp + ux * stiff
    if (line.turn > 0) {
      const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x))
      const off = Math.atan2(Math.sin(line.yaw - yaw), Math.cos(line.yaw - yaw))
      const twist = line.turn / PACE
      w.y = w.y * Math.max(0, 1 - 2 * twist * dt * 0.5) + off * twist * twist * dt
    } else w.y *= Math.max(0, 1 - 0.25 * dt)
    body.setAngvel(w, true)
  }
}
