import type { Player, Troupe } from '../draw/troupe.ts'
import { TAU, clamp, mix, settle, type Random } from '../maths.ts'
import type { Captive, Flock, Spot } from '../pact.ts'
import type { Fx } from './fx.ts'

export type Kin = 'cub' | 'brasa'

export interface Anchor {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly yaw: number
  readonly pitch: number
  readonly roll: number
  readonly vx: number
  readonly vz: number
  readonly there: boolean
}

export interface PenSpec {
  readonly id: string
  readonly kin: Kin
  readonly size: number
  readonly coat: string
  readonly anchor: () => Anchor
  readonly hung?: boolean
}

const SIDES = [['front', -1, 0], ['back', 1, 0], ['left', 0, 1], ['right', 0, -1]] as const
const ROOF_FALL = 14
const FILL = 300

export class Pen {
  readonly id: string
  readonly kin: Kin
  readonly size: number
  readonly hung: boolean
  readonly player: Player
  readonly anchor: () => Anchor
  captive: Captive | null = null
  open = false
  age = 0
  jolt = 0
  x = 0
  y = 0
  z = 0
  seed = 0
  #roof = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, turn: 0 }
  #lean = [1, 1, 1, 1]

  constructor(troupe: Troupe, { id, kin, size, coat, anchor, hung = false }: PenSpec, seed: number) {
    this.id = id
    this.kin = kin
    this.size = size
    this.hung = hung
    this.anchor = anchor
    this.seed = seed
    this.player = troupe.cast('cage', coat, { far: 260, fine: 34 })
    this.player.scale = size
  }

  break(random: Random) {
    this.open = true
    this.age = 0
    const roof = this.#roof
    roof.x = roof.y = roof.z = roof.turn = 0
    roof.vx = (random() - 0.5) * 5
    roof.vz = (random() - 0.5) * 5
    roof.vy = 6.5 + random() * 2.5
    this.#lean = this.#lean.map(() => 0.85 + random() * 0.3)
  }

  shut() {
    this.open = false
    this.age = 0
    this.jolt = 0
    this.player.rest()
  }

  pose(dt: number, time: number) {
    const { player } = this
    this.age += dt
    const anchor = this.anchor()
    player.hidden = !anchor.there
    if (player.hidden) return anchor
    const { seed } = this
    const struggle = this.open ? 0 : clamp(Math.sin(time * 0.9 + seed * 3) * 3 - 1.6)
    this.jolt = mix(this.jolt, 0, settle(3.5, dt))
    const shake = struggle * 0.035 + this.jolt * 0.16
    const sway = this.hung ? Math.sin(time * 1.15 + seed) * 0.07 + this.jolt * Math.sin(time * 6) * 0.3 : 0
    player.at(anchor.x, anchor.y, anchor.z, anchor.yaw + Math.sin(time * 31 + seed) * shake * 0.6, anchor.pitch + Math.sin(time * 27) * shake * 0.5 + sway * 0.6, anchor.roll + Math.sin(time * 23 + seed) * shake + sway)
    this.x = anchor.x
    this.y = anchor.y
    this.z = anchor.z
    if (this.open) {
      const t = clamp(this.age / 0.42)
      const fall = t * t
      const after = this.age - 0.42
      const spring = after > 0 ? Math.exp(-after * 6) * Math.sin(after * 24) * 0.14 : 0
      SIDES.forEach(([name, x, z], i) => player.turn(player.bone(name), x * (fall - spring) * 1.42 * this.#lean[i], 0, z * (fall - spring) * 1.42 * this.#lean[i]))
      const roof = this.#roof
      roof.vy -= ROOF_FALL * dt
      roof.x += roof.vx * dt
      roof.y += roof.vy * dt
      roof.z += roof.vz * dt
      roof.turn += dt * 5
      const bone = player.bone('roof')
      player.shift(bone, roof.x, roof.y, roof.z)
      player.turn(bone, roof.turn, roof.turn * 0.4, roof.turn * 0.7)
      player.swell(bone, clamp(2.4 - this.age, 0.001, 1))
      player.swell(player.bone('lock'), 0.001)
    }
    return anchor
  }
}

export class Pens {
  readonly list: Pen[] = []
  readonly found = new Set<string>()
  total = 0
  readonly #troupe: Troupe
  readonly #fx: Fx
  readonly #random: Random
  readonly #freed: (pen: Pen, kin: Kin) => void
  #flock: Flock | null = null
  #wait = 0

  constructor(troupe: Troupe, fx: Fx, random: Random, freed: (pen: Pen, kin: Kin) => void) {
    this.#troupe = troupe
    this.#fx = fx
    this.#random = random
    this.#freed = freed
  }

  add(spec: PenSpec) {
    const pen = new Pen(this.#troupe, spec, this.list.length * 7 + 3)
    this.list.push(pen)
    this.total++
    return pen
  }

  meet(flock: Flock) {
    this.#flock = flock
  }

  #fill(pen: Pen, dt: number) {
    this.#wait -= dt
    if (!this.#flock || this.#wait > 0) return
    this.#wait = 0.25
    pen.captive = this.#flock.captive(pen.kin, pen.seed)
  }

  refill(pen: Pen) {
    pen.shut()
    pen.captive?.dispose()
    pen.captive = null
    pen.seed += 1
  }

  burst(pen: Pen, vx: number, vy: number, vz: number) {
    if (pen.open) return false
    pen.break(this.#random)
    const { x, y, z, size } = pen
    const fx = this.#fx
    const random = this.#random
    fx.planks(x, y + 1, z, 7, 0.9, vx * 0.4, vz * 0.4)
    for (let i = 0; i < 4; i++) fx.bits?.toss('bar', x, y + 1.3, z, (random() - 0.5) * 9 + vx * 0.5, 4 + random() * 5, (random() - 0.5) * 9 + vz * 0.5, size)
    fx.pop(x, y + 1.3 * size, z, 2.1 * size)
    fx.stars(x, y + 1.6 * size, z, 9, 6)
    fx.sound('cage', x, y, z, 1, 1, 26)
    fx.sound('chain', x, y, z, 0.9, 1, 26)
    fx.sound('wood', x, y, z, 0.6, 0.85, 26)
    if (pen.captive) {
      const turn = random() * TAU
      pen.captive.release(vx * 0.4 + Math.cos(turn) * 2, 6.5 + vy, vz * 0.4 + Math.sin(turn) * 2)
      pen.captive = null
      this.found.add(pen.id)
      this.#freed(pen, pen.kin)
    }
    return true
  }

  step(dt: number, time: number, car: Spot, eye: Spot) {
    for (const pen of this.list) {
      const anchor = pen.pose(dt, time)
      const away = Math.hypot(anchor.x - eye.x, anchor.z - eye.z)
      if (!pen.captive && !pen.open && away < FILL && anchor.there) this.#fill(pen, dt)
      const { captive } = pen
      if (!captive) continue
      if (away > FILL + 50 || !anchor.there) {
        captive.dispose()
        pen.captive = null
        continue
      }
      const near = Math.hypot(pen.x - car.x, pen.z - car.z)
      captive.mood(clamp(0.35 + Math.sin(time * 0.4 + pen.seed) * 0.25 + (near < 14 ? -0.4 : 0)), clamp(Math.sin(time * 0.9 + pen.seed * 3) * 3 - 1.6 + (near < 14 ? 0.6 : 0) + pen.jolt))
      captive.place(anchor.x, anchor.y + 0.3 * pen.size, anchor.z, anchor.yaw + Math.sin(time * 0.35 + pen.seed) * 0.7)
    }
  }
}
