import { clamp, vec, type Vec } from './math.ts'
import type { Physics } from './world.ts'

export interface Haven {
  x: number
  y: number
  z: number
  yaw: number
}

export type Rescue = 'none' | 'leap' | 'return'

const ROOM = 1.7
const POCKET = 4.5
const BLOCKED = 1.2
const PACE = 3
const CALM = 0.4
const LEVEL = 0.72
const STEEP = 0.5
const BOTH = 0.42
const HANGING = 0.8
const TILTED = 1.2
const STUBBORN = 1.7
const AGAIN = 0.55
const SOONER = 0.3
const REST = 0.5
const LIMIT = 2.2
const FIELD = 11
const JAMMED = 0.5
const LEAPS = 2
const KEPT = 6
const APART = 14
const SOON = 14
const APARTED = 6
const NEARBY = 90
const ROUND = 8
const ELBOW = 2.3
const VIEW = 14
const RINGS = [5, 8, 12, 17, 24, 32]

export class Escape {
  leaps = 0
  gentle = false
  #anchor = vec(Infinity, 0, 0)
  #pocket = vec(Infinity, 0, 0)
  #pushing = 0
  #ahead = 0
  #back = 0
  #hanging = 0
  #tilted = 0
  #rest = 0
  #calm = 0
  #trouble = 0
  #far = 0
  #begun = vec(Infinity, 0, 0)
  #havens: Haven[] = []
  #since = Infinity

  step(at: Vec, way: number, wheels: number, touching: boolean, up: number, pace: number, dt: number): Rescue {
    this.#since += dt
    if (this.#rest > 0) {
      const from = this.#anchor
      this.#far = Math.max(this.#far, Math.hypot(at.x - from.x, at.y - from.y, at.z - from.z))
      this.#rest = Math.max(0, this.#rest - dt)
      if (this.#rest === 0 && this.#far < JAMMED) return 'return'
    }
    const flat = wheels > 2 && up > LEVEL
    this.#calm = flat && pace > PACE ? this.#calm + dt : 0
    if (this.#calm > CALM) this.leaps = 0
    if (this.#late(at, way, this.leaps > 0 || (!flat && (wheels > 0 || touching)), dt)) return 'return'
    if (this.#rest > 0) return 'none'
    if (this.#gone(this.#pocket, at, POCKET)) this.#ahead = this.#back = 0
    if (way && pace < BLOCKED) {
      if (way > 0) this.#ahead += dt
      else this.#back += dt
    }
    if (this.#gone(this.#anchor, at, ROOM)) {
      this.#pushing = this.#hanging = this.#tilted = 0
      return 'none'
    }
    if (!way) return 'none'
    if (!(flat && pace > PACE)) this.#pushing += dt
    this.#hanging = wheels < 3 && (wheels > 0 || touching) ? this.#hanging + dt : 0
    this.#tilted = up < LEVEL ? this.#tilted + dt * (up < STEEP ? 2 : 1) : 0
    const haste = this.leaps ? AGAIN : 1
    const both = this.#ahead > BOTH && this.#back > BOTH
    const stubborn = this.#pushing > STUBBORN * (this.leaps ? SOONER : 1)
    const hanging = this.#hanging > HANGING * haste
    if (!(both || stubborn || hanging || this.#tilted > TILTED * haste)) return 'none'
    this.gentle = hanging && !this.leaps
    return this.leap(at) ? 'leap' : 'return'
  }

  #gone(from: Vec, at: Vec, room: number) {
    const x = at.x - from.x
    const y = at.y - from.y
    const z = at.z - from.z
    if (x * x + y * y + z * z < room * room) return false
    from.x = at.x
    from.y = at.y
    from.z = at.z
    return true
  }

  #late(at: Vec, way: number, bad: boolean, dt: number) {
    if (this.#gone(this.#begun, at, this.#calm > CALM ? 0 : FIELD)) {
      this.#trouble = 0
      return false
    }
    if (way && bad) this.#trouble += dt
    if (this.#trouble < LIMIT) return false
    this.#trouble = 0
    return true
  }

  leap(at: Vec, most = LEAPS) {
    this.#settle(at)
    this.#rest = REST
    this.#far = 0
    return this.leaps++ < most
  }

  keep(x: number, y: number, z: number, yaw: number) {
    const last = this.#havens.at(-1)
    if (last && Math.hypot(last.x - x, last.z - z) < APART) return
    if (this.#havens.length >= KEPT) this.#havens.splice(1, 1)
    this.#havens.push({ x, y, z, yaw })
  }

  refuge(physics: Physics, at: Vec, safe: Haven, ignore: number): Haven {
    const havens = this.#havens
    const soon = this.#since < SOON
    this.#since = 0
    const near = Number.isFinite(at.x + at.z) ? at : safe
    const away = (spot: Haven) => Math.hypot(spot.x - near.x, spot.z - near.z)
    const far = (spot: Haven) => away(spot) >= APARTED && away(spot) < NEARBY
    if (soon && havens.length > 1) havens.pop()
    else if (!(away(safe) < APARTED) && this.#clear(physics, safe, ignore)) return this.#facing(physics, safe, ignore)
    for (let i = havens.length - 1; i >= 0; i--) if (far(havens[i]) && this.#clear(physics, havens[i], ignore)) return this.#facing(physics, havens[i], ignore)
    const { ground } = physics
    for (const radius of RINGS)
      for (let i = 0; i < 12; i++) {
        const angle = (i * Math.PI) / 6 + radius
        const x = safe.x + Math.cos(angle) * radius
        const z = safe.z + Math.sin(angle) * radius
        const spot = { x, y: ground.height(x, z), z, yaw: safe.yaw }
        if (ground.water(x, z) < spot.y && this.#clear(physics, spot, ignore)) return this.#facing(physics, spot, ignore)
      }
    return havens[0] ?? safe
  }

  forget() {
    this.#havens.length = 0
    this.#since = Infinity
  }

  #clear(physics: Physics, { x, y, z }: Haven, ignore: number) {
    const { ground } = physics
    if (y - ground.height(x, z) < 0.6 && Math.max(Math.abs(ground.height(x - 1.5, z) - ground.height(x + 1.5, z)), Math.abs(ground.height(x, z - 1.5) - ground.height(x, z + 1.5))) > 1.2) return false
    const from = vec(x, y + 2.4, z)
    const way = vec(0, -1, 0)
    if ((physics.cast(from, way, 2.1, 'solid', ignore)?.distance ?? 9) < 2.1) return false
    if (!physics.cast(from, way, 3.2, 'solid', ignore)) return false
    way.y = 0
    from.y = y + 0.75
    for (let i = 0; i < ROUND; i++) {
      way.x = Math.cos((i / ROUND) * Math.PI * 2)
      way.z = Math.sin((i / ROUND) * Math.PI * 2)
      if (physics.cast(from, way, ELBOW, 'solid', ignore)) return false
    }
    return true
  }

  #facing(physics: Physics, { x, y, z, yaw }: Haven, ignore: number): Haven {
    const from = vec(x, y + 0.9, z)
    const way = vec()
    let best = -Infinity
    let turn = yaw
    for (let i = 0; i < ROUND; i++) {
      const angle = yaw + (i / ROUND) * Math.PI * 2
      way.x = -Math.sin(angle)
      way.z = -Math.cos(angle)
      const room = (physics.cast(from, way, VIEW, 'solid', ignore)?.distance ?? VIEW) / VIEW
      const drop = Math.abs(physics.ground.height(x + way.x * 5, z + way.z * 5) - physics.ground.height(x, z))
      const score = room + Math.cos(angle - yaw) * 0.25 - clamp(drop / 5, 0, 1) * 0.6
      if (score <= best) continue
      best = score
      turn = angle
    }
    return { x, y, z, yaw: Math.atan2(Math.sin(turn), Math.cos(turn)) }
  }

  reset(at: Vec) {
    this.#settle(at)
    this.#begun.x = Infinity
    this.#rest = this.#calm = this.#trouble = this.leaps = 0
  }

  #settle(at: Vec) {
    this.#gone(this.#anchor, at, 0)
    this.#gone(this.#pocket, at, 0)
    this.#ahead = this.#back = this.#pushing = this.#hanging = this.#tilted = 0
  }
}
