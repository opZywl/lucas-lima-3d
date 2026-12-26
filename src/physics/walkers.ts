import type { RigidBody, World } from '@dimforge/rapier3d-compat'
import type { BodyState } from './body.ts'
import { GROUPS } from './groups.ts'
import { unit, vec, type Vec } from './math.ts'
import { PACE } from './pace.ts'
import type { Rapier } from './shapes.ts'

const RADIUS = 0.27
const HALF = 0.6
const FOOT = RADIUS + HALF
const NEAR = 45
const SPRINT = 9 / PACE
const REACH = 8
const SPARE = 0.3
const CAR_HALF_X = 0.9
const CAR_HALF_Z = 2.08
const LATE_BRAKE = 12
const HARD_BRAKE = 70

export class Walkers {
  count = 0
  pressed = new Float32Array(0)
  #R: Rapier
  #world: World
  #focus: Vec
  #bodies: RigidBody[] = []
  #goal = new Float32Array(0)
  #here = new Float32Array(0)
  #active = new Uint8Array(0)
  #v = vec()

  constructor(R: Rapier, world: World, focus: Vec) {
    this.#R = R
    this.#world = world
    this.#focus = focus
  }

  add(count: number) {
    const R = this.#R
    const first = this.count
    this.count += count
    const widen = (old: Float32Array, size: number) => {
      const next = new Float32Array(size)
      next.set(old)
      return next
    }
    this.#goal = widen(this.#goal, this.count * 3)
    this.#here = widen(this.#here, this.count * 3)
    this.pressed = widen(this.pressed, this.count)
    const active = new Uint8Array(this.count)
    active.set(this.#active)
    this.#active = active
    for (let i = first; i < this.count; i++) {
      this.#goal[i * 3 + 1] = this.#here[i * 3 + 1] = -500
      const body = this.#world.createRigidBody(R.RigidBodyDesc.kinematicVelocityBased().setTranslation(0, -500, 0).setEnabled(false))
      this.#world.createCollider(R.ColliderDesc.capsule(HALF, RADIUS).setCollisionGroups(GROUPS.walker).setFriction(0.3), body)
      this.#bodies.push(body)
    }
    return first
  }

  set(i: number, x: number, y: number, z: number) {
    this.#goal[i * 3] = x
    this.#goal[i * 3 + 1] = y
    this.#goal[i * 3 + 2] = z
  }

  drive(span: number) {
    if (span <= 0) return
    for (let i = 0; i < this.count; i++) {
      const s = i * 3
      const x = this.#goal[s]
      const y = this.#goal[s + 1]
      const z = this.#goal[s + 2]
      const near = Math.abs(x - this.#focus.x) < NEAR && Math.abs(z - this.#focus.z) < NEAR && y > -400
      const body = this.#bodies[i]
      const v = this.#v
      if (!near) {
        if (this.#active[i]) body.setEnabled(false)
        this.#active[i] = 0
        this.pressed[i] = 0
        this.#store(s, x, y, z)
        continue
      }
      const dx = x - this.#here[s]
      const dy = y - this.#here[s + 1]
      const dz = z - this.#here[s + 2]
      const jump = dx * dx + dy * dy + dz * dz > (SPRINT * span) ** 2 + 0.25
      if (!this.#active[i] || jump) {
        if (!this.#active[i]) body.setEnabled(true)
        this.#active[i] = 1
        v.x = x
        v.y = y + FOOT
        v.z = z
        body.setTranslation(v, true)
        v.x = v.y = v.z = 0
        body.setLinvel(v, true)
      } else {
        v.x = dx / span
        v.y = dy / span
        v.z = dz / span
        body.setLinvel(v, true)
      }
      this.#store(s, x, y, z)
    }
  }

  brace(car: BodyState, speed: number, mass: number): number {
    let block = 0
    const { position, right, back } = car
    for (let i = 0; i < this.count; i++) {
      this.pressed[i] = 0
      if (!this.#active[i]) continue
      const s = i * 3
      const dx = this.#here[s] - position.x
      const dy = this.#here[s + 1] - position.y
      const dz = this.#here[s + 2] - position.z
      if (dx * dx + dz * dz > REACH * REACH || dy > 1.6 || dy < -1.9) continue
      const side = dx * right.x + dz * right.z
      const along = dx * back.x + dz * back.z
      if (Math.abs(side) > CAR_HALF_X + RADIUS + 0.06) continue
      const gap = Math.abs(along) - CAR_HALF_Z
      if (gap < -0.7) continue
      const way = along < 0 ? 1 : -1
      const closing = speed * PACE * way
      const gentle = 1 - unit((Math.abs(closing) - 6.2) / 2.4)
      if (gentle <= 0) continue
      const room = gap - RADIUS - SPARE
      const need = closing > 0.03 ? (closing * closing) / (2 * Math.max(room, 0.06)) : 0
      const brake = Math.max(need > LATE_BRAKE ? need * 1.15 : 0, room < 0.3 ? closing * 22 : 0)
      const near = gentle * Math.max(1 - unit(room / 0.4), brake > 0 ? 0.9 : 0)
      if (near > Math.abs(block)) block = near * way
      this.pressed[i] = near
      if (brake <= 0) continue
      const force = (Math.min(brake, HARD_BRAKE) / (PACE * PACE)) * mass * gentle * way
      car.push(back.x * force, 0, back.z * force)
    }
    return block
  }

  relax() {
    this.pressed.fill(0)
  }

  #store(s: number, x: number, y: number, z: number) {
    this.#here[s] = x
    this.#here[s + 1] = y
    this.#here[s + 2] = z
  }
}
