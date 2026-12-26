import type { RigidBody, World } from '@dimforge/rapier3d-compat'
import type { BodyState } from './body.ts'
import { GROUPS } from './groups.ts'
import { grow, unit, vec, type Vec } from './math.ts'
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
const ARM = 3
const TURNS = 12
const STANDING = 0.002
const STILL = 1e-4
const FEET = 0.4

export interface Company {
  stirs(x: number, z: number, margin: number): boolean
  rests(x: number, z: number, margin: number): boolean
}

export class Walkers {
  count = 0
  solid = 0
  pressed = new Float32Array(0)
  #R: Rapier
  #world: World
  #focus: Vec
  #company: Company
  #bodies: RigidBody[] = []
  #goal = new Float32Array(0)
  #here = new Float32Array(0)
  #active = new Uint8Array(0)
  #solid = new Uint8Array(0)
  #beside = new Uint8Array(0)
  #moves = new Uint8Array(0)
  #turn = 0
  #v = vec()

  constructor(R: Rapier, world: World, focus: Vec, company: Company) {
    this.#R = R
    this.#world = world
    this.#focus = focus
    this.#company = company
  }

  add(count: number) {
    const R = this.#R
    const first = this.count
    this.count += count
    this.#goal = grow(this.#goal, this.count * 3)
    this.#here = grow(this.#here, this.count * 3)
    this.pressed = grow(this.pressed, this.count)
    this.#active = grow(this.#active, this.count)
    this.#solid = grow(this.#solid, this.count)
    this.#beside = grow(this.#beside, this.count)
    this.#moves = grow(this.#moves, this.count)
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
    this.#turn = (this.#turn + 1) % TURNS
    this.solid = 0
    for (let i = 0; i < this.count; i++) {
      const s = i * 3
      const x = this.#goal[s]
      const y = this.#goal[s + 1]
      const z = this.#goal[s + 2]
      const dx = x - this.#here[s]
      const dy = y - this.#here[s + 1]
      const dz = z - this.#here[s + 2]
      this.#here[s] = x
      this.#here[s + 1] = y
      this.#here[s + 2] = z
      const near = Math.abs(x - this.#focus.x) < NEAR && Math.abs(z - this.#focus.z) < NEAR && y > -400
      this.#active[i] = near ? 1 : 0
      if (!near) this.pressed[i] = 0
      const body = this.#bodies[i]
      if (!near || !this.#meets(i, x, z, Math.abs(dx) + Math.abs(dz))) {
        if (this.#solid[i]) body.setEnabled(false)
        this.#solid[i] = this.#moves[i] = 0
        continue
      }
      this.solid++
      const v = this.#v
      const fresh = !this.#solid[i]
      if (fresh || dx * dx + dy * dy + dz * dz > (SPRINT * span) ** 2 + 0.25) {
        if (fresh) body.setEnabled(true)
        this.#solid[i] = this.#moves[i] = 1
        v.x = x
        v.y = y + FOOT
        v.z = z
        body.setTranslation(v, true)
        v.x = v.y = v.z = 0
      } else {
        v.x = dx / span
        v.y = dy / span
        v.z = dz / span
      }
      const moves = Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > STILL
      if (moves || this.#moves[i]) body.setLinvel(v, moves)
      this.#moves[i] = moves ? 1 : 0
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

  #meets(i: number, x: number, z: number, pace: number) {
    const company = this.#company
    if (i % TURNS === this.#turn) this.#beside[i] = pace > STANDING && company.rests(x, z, FEET + Math.min(pace, 0.1) * TURNS * 1.5) ? 1 : 0
    if (this.#beside[i] || company.stirs(x, z, ARM)) return true
    return this.#solid[i] > 0 && company.rests(x, z, FEET)
  }
}
