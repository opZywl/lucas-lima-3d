import type { RigidBody } from '@dimforge/rapier3d-compat'
import { GRAVITY } from '../../physics/car.ts'
import { clamp, quat, unit, vec } from '../../physics/math.ts'
import { PACE } from '../../physics/pace.ts'
import type { Physics, PhysicsPart } from '../../physics/world.ts'
import { deckAt, HOOP } from './build.ts'
import type { Raft } from './raft.ts'

const WIDE = 4.2
const REACH = 13
const FOOT = 5.4
const LIP = -5
const EDGE = -2.9
const ROLLING = 2
const COMING = 6
const STRAIGHT = 0.5
const SPEED = 18
const FAST = 25
const HASTE = 60
const SITS = -0.47
const GLIDE = 0.1
const SPAN = 2.1
const MIDDLE = 0.85
const AGAIN = 1.2
const FLOATY = 0.45
const FALL = GRAVITY * PACE * PACE * (1 - FLOATY)
const TRICK = 21
const ROLL = Math.PI * 2

export class Springboard implements PhysicsPart {
  kicks = 0
  rolls = 0
  tricks = true
  #raft: Raft
  #body: RigidBody
  #ahead: number
  #detach: () => void
  #rest = 0
  #air = 0
  #whole = 0
  #around = 0
  #pace = 0
  #swift = 0
  #p = vec()
  #v = vec()
  #w = vec()
  #q = quat()

  constructor(physics: Physics, body: RigidBody, raft: Raft, ahead: number) {
    this.#raft = raft
    this.#body = body
    this.#ahead = ahead
    this.#detach = physics.attach(this)
  }

  get flying() {
    return this.#air > 0
  }

  before(dt: number) {
    const real = dt / PACE
    this.#rest -= real
    const raft = this.#raft
    if (!raft.active || !this.#body.isDynamic()) {
      this.#air = 0
      return
    }
    const p = this.#body.translation(this.#p)
    const dx = p.x - raft.x
    const dz = p.z - raft.z
    const fx = -Math.sin(raft.yaw)
    const fz = -Math.cos(raft.yaw)
    const deep = -(dx * fx + dz * fz)
    const aside = dz * fx - dx * fz
    if (this.#air > 0) return this.#fly(dt, real, fx, fz, dx * dx + dz * dz)
    if (Math.abs(aside) > WIDE || deep > REACH || deep < LIP) return
    const high = p.y - raft.level - raft.y
    if (high < -1.6 || high > 3.4) return
    const v = this.#body.linvel(this.#v)
    const along = (v.x * fx + v.z * fz) * PACE
    const deck = deep < FOOT
    if (along < (deck ? ROLLING : COMING)) return
    const q = this.#body.rotation(this.#q)
    if (-2 * (q.x * q.z + q.w * q.y) * fx - (1 - 2 * (q.x * q.x + q.y * q.y)) * fz < STRAIGHT) return
    const grip = unit((REACH - deep) / (REACH - FOOT))
    const drift = (v.z * fx - v.x * fz) * PACE
    const slide = ((clamp(-aside * 5, -8, 8) - drift) * (1 - Math.exp(-14 * grip * real))) / PACE
    v.x -= fz * slide
    v.z += fx * slide
    if (!deck) {
      this.#swift = along
      this.#body.setLinvel(v, true)
      this.#steer(raft.yaw, 0, 0, 5, 6 * grip, real, true)
      return
    }
    this.#swift = Math.max(this.#swift, along)
    const more = Math.min(HASTE * real, Math.max(0, SPEED - along)) / PACE
    v.x += fx * more
    v.z += fz * more
    const still = SITS - raft.y
    const bow = Math.max(still, deckAt(deep - SPAN))
    const stern = Math.max(still, deckAt(deep + SPAN))
    const wanted = (bow + stern) / 2 + GLIDE
    const soon = (Math.max(still, deckAt(deep - SPAN - 0.3)) + Math.max(still, deckAt(deep + SPAN - 0.3))) / 2 + GLIDE
    if (high < wanted + 0.35) v.y = Math.max(v.y, (((soon - wanted) / 0.3) * along + clamp((wanted - high) * 12, -4, 9)) / PACE)
    if (deep < EDGE && this.#rest <= 0) this.#kick(v, fx, fz, deep, aside, along, p.y - raft.level)
    this.#body.setLinvel(v, true)
    this.#steer(raft.yaw, Math.atan2(bow - stern, SPAN * 2), 0, 16, 22, real, false)
  }

  dispose() {
    this.#detach()
  }

  #kick(v: { x: number; y: number; z: number }, fx: number, fz: number, deep: number, aside: number, along: number, high: number) {
    const pace = clamp(along, SPEED, FAST)
    const time = (this.#ahead + deep) / pace
    const up = (HOOP - MIDDLE - high) / time + (FALL * time) / 2
    const side = (-aside / time) * 0.85
    v.x = (fx * pace - fz * side) / PACE
    v.z = (fz * pace + fx * side) / PACE
    v.y = up / PACE
    this.#rest = AGAIN
    this.#air = 1e-3
    this.#whole = (up + Math.sqrt(up * up + 2 * FALL * Math.max(0, high))) / FALL
    this.#pace = pace
    this.kicks++
    this.#around = this.tricks && this.#swift > TRICK ? (this.rolls++ % 2 ? -1 : 1) : 0
    this.#swift = 0
  }

  #fly(dt: number, real: number, fx: number, fz: number, gap: number) {
    this.#air += real
    const v = this.#body.linvel(this.#v)
    const along = (v.x * fx + v.z * fz) * PACE
    const low = this.#p.y - this.#raft.level < 0.1
    if (gap > 3600 || along < this.#pace * 0.6 || this.#air > this.#whole * 1.3 || (low && this.#air > 0.3)) {
      this.#air = 0
      return
    }
    v.y += GRAVITY * dt * FLOATY
    this.#body.setLinvel(v, true)
    const t = unit((this.#air / this.#whole - 0.06) / 0.76)
    const roll = this.#around * ROLL * t * t * (3 - 2 * t)
    this.#steer(Math.atan2(-v.x, -v.z), clamp(Math.atan2(v.y * PACE, along) * 0.8, -0.35, 0.7), roll, 16, 26, real, false)
  }

  #steer(yaw: number, pitch: number, roll: number, rate: number, hold: number, real: number, flat: boolean) {
    const sy = Math.sin(yaw / 2)
    const cy = Math.cos(yaw / 2)
    const sx = Math.sin(pitch / 2)
    const cx = Math.cos(pitch / 2)
    const sz = Math.sin(roll / 2)
    const cz = Math.cos(roll / 2)
    const ax = cy * sx
    const ay = sy * cx
    const az = -sy * sx
    const aw = cy * cx
    const x = ax * cz + ay * sz
    const y = ay * cz - ax * sz
    const z = az * cz + aw * sz
    const w = aw * cz - az * sz
    const q = this.#body.rotation(this.#q)
    const ew = w * q.w + x * q.x + y * q.y + z * q.z
    const way = ew < 0 ? -1 : 1
    const ex = (x * q.w - w * q.x - y * q.z + z * q.y) * way
    const ey = (y * q.w - w * q.y - z * q.x + x * q.z) * way
    const ez = (z * q.w - w * q.z - x * q.y + y * q.x) * way
    const spin = this.#body.angvel(this.#w)
    const blend = 1 - Math.exp(-hold * real)
    const speed = (2 * rate) / PACE
    if (!flat) {
      spin.x += (ex * speed - spin.x) * blend
      spin.z += (ez * speed - spin.z) * blend
    }
    spin.y += (ey * speed - spin.y) * blend
    this.#body.setAngvel(spin, true)
  }
}
