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
const AFLOAT = 2.5
const SHUT = 2.4
const SAILING = 0.2
const TRIES = 3
const KEPT = 6
const APART = 14
const SOON = 14
const APARTED = 6
const NEARBY = 90
const ROUND = 8
const ELBOW = 2.3
const VIEW = 14
const KEEL = 1.6
const RINGS = [5, 8, 12, 17, 24, 32]
const STEPS = 4
const BUMPY = 2.4
const BESIDE = 3.5
const HALTS = 10
const WADES = 8
const SKY = 40
const SHELF = 1.5
const DECK = 0.8
const PLUNGE = 16
const FLAT = 0.94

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
  #tries = 0
  #quiet = 0
  #perch = vec(Infinity, 0, 0)
  #begun = vec(Infinity, 0, 0)
  #havens: Haven[] = []
  #moorings: Haven[] = []
  #since = Infinity

  step(at: Vec, way: number, wheels: number, touching: boolean, up: number, pace: number, dt: number, afloat = false): Rescue {
    this.#since += dt
    this.#quiet += dt
    if (this.#rest > 0) {
      const from = this.#anchor
      this.#far = Math.max(this.#far, Math.hypot(at.x - from.x, at.y - from.y, at.z - from.z))
      this.#rest = Math.max(0, this.#rest - dt)
      if (this.#rest === 0 && this.#far < JAMMED) return 'return'
    }
    const flat = wheels > 2 && up > LEVEL
    this.#calm = flat && pace > PACE ? this.#calm + (afloat ? dt * SAILING : dt) : 0
    if (this.#calm > CALM) this.leaps = 0
    if (this.#late(at, way, afloat || this.leaps > 0 || (!flat && (wheels > 0 || touching)), afloat ? dt / AFLOAT : dt)) return 'return'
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
    const shut = afloat && this.#ahead + this.#back > SHUT
    const stubborn = shut || this.#pushing > STUBBORN * (this.leaps ? SOONER : 1)
    const hanging = this.#hanging > HANGING * haste
    if (!(both || stubborn || hanging || this.#tilted > TILTED * haste)) return 'none'
    this.gentle = hanging && !this.leaps
    return this.leap(at, afloat ? LEAPS * AFLOAT : LEAPS) ? 'leap' : 'return'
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
    if (this.#gone(this.#perch, at, this.#quiet > SOON ? 0 : FIELD)) this.#tries = 0
    this.#quiet = 0
    return this.leaps++ < most && this.#tries++ < TRIES
  }

  keep(x: number, y: number, z: number, yaw: number, afloat = false) {
    const list = afloat ? this.#moorings : this.#havens
    const last = list.at(-1)
    if (last && Math.hypot(last.x - x, last.z - z) < APART) return
    if (list.length >= KEPT) list.splice(1, 1)
    list.push({ x, y, z, yaw })
  }

  mooring(physics: Physics, at: Vec, ignore: number): Haven | null {
    const list = this.#moorings
    const near = (spot: Haven) => Math.hypot(spot.x - at.x, spot.z - at.z)
    if (this.#since < SOON) list.pop()
    this.#since = 0
    for (let i = list.length - 1; i >= 0; i--) {
      const spot = list[i]
      if (this.#deep(physics, spot.x, spot.z) && near(spot) >= APARTED && near(spot) < NEARBY && this.#roomy(physics, spot, ignore)) return this.#facing(physics, spot, ignore)
    }
    for (const radius of RINGS)
      for (let i = 0; i < 12; i++) {
        const angle = (i * Math.PI) / 6 + radius
        const x = at.x + Math.cos(angle) * radius
        const z = at.z + Math.sin(angle) * radius
        const spot = { x, y: physics.water.still(x, z), z, yaw: Math.atan2(-Math.cos(angle), -Math.sin(angle)) }
        if (!this.#deep(physics, x, z) || physics.cast(vec(x, spot.y + SKY, z), vec(0, -1, 0), SKY, 'solid', ignore)) continue
        if (this.#roomy(physics, spot, ignore)) return spot
      }
    return null
  }

  adrift(physics: Physics, { x, y, z }: Vec) {
    return this.#deep(physics, x, z) && y - physics.water.still(x, z) < SHELF
  }

  #deep({ water, ground }: Physics, x: number, z: number) {
    return water.still(x, z) - ground.height(x, z) > KEEL
  }

  refuge(physics: Physics, at: Vec, safe: Haven, ignore: number): Haven {
    const havens = this.#havens
    const soon = this.#since < SOON
    this.#since = 0
    const near = Number.isFinite(at.x + at.z) ? at : safe
    const away = (spot: Haven) => Math.hypot(spot.x - near.x, spot.z - near.z)
    const far = (spot: Haven) => away(spot) >= APARTED && away(spot) < NEARBY
    const { ground } = physics
    const aloft = ({ x, y, z }: Vec) => y - ground.height(x, z) > STEPS
    if (soon || this.#wild(physics, safe)) {
      const lane = this.#lane(physics, near, safe.yaw, soon ? APARTED : 0, ignore)
      if (lane && !(aloft(near) && near.y - lane.y > PLUNGE)) return lane
    }
    if (soon && havens.length > 1) havens.pop()
    else if (!(away(safe) < APARTED) && this.#clear(physics, safe, ignore)) return this.#facing(physics, safe, ignore)
    for (let i = havens.length - 1; i >= 0; i--) if (far(havens[i]) && this.#clear(physics, havens[i], ignore)) return this.#facing(physics, havens[i], ignore)
    for (const above of aloft(safe) ? [true, false] : [false])
      for (const radius of RINGS)
        for (let i = 0; i < 12; i++) {
          const angle = (i * Math.PI) / 6 + radius
          const x = safe.x + Math.cos(angle) * radius
          const z = safe.z + Math.sin(angle) * radius
          const y = above ? this.#deck(physics, x, safe.y, z, ignore) : ground.height(x, z)
          if (y === null) continue
          const spot = { x, y, z, yaw: safe.yaw }
          if (ground.water(x, z) < y && this.#clear(physics, spot, ignore)) return this.#facing(physics, spot, ignore)
        }
    return havens[0] ?? safe
  }

  #deck(physics: Physics, x: number, y: number, z: number, ignore: number) {
    const hit = physics.cast(vec(x, y + 2.4, z), vec(0, -1, 0), 3.4, 'solid', ignore)
    const floor = hit ? y + 2.4 - hit.distance : 0
    return hit && Math.abs(floor - y) <= DECK && hit.normal.y >= FLAT ? floor : null
  }

  #wild({ ground, roads }: Physics, { x, y, z }: Haven) {
    if (y - ground.height(x, z) > STEPS) return false
    let low = Infinity
    let high = -Infinity
    for (let i = 0; i < ROUND; i++) {
      const angle = (i / ROUND) * Math.PI * 2
      const height = ground.height(x + Math.cos(angle) * STEPS, z + Math.sin(angle) * STEPS)
      low = Math.min(low, height)
      high = Math.max(high, height)
    }
    if (high - low < BUMPY) return false
    for (const points of roads) for (const [px, py, pz] of points) if (Math.hypot(px - x, pz - z) < BESIDE && Math.abs(py - y) < STEPS) return false
    return true
  }

  #lane(physics: Physics, at: Vec, yaw: number, least: number, ignore: number): Haven | null {
    let from = least
    for (let halt = 0; halt < HALTS; halt++) {
      let best = Infinity
      let spot: Haven | null = null
      for (const points of physics.roads)
        for (let i = 2; i < points.length - 2; i++) {
          const [x, y, z] = points[i]
          const away = Math.hypot(x - at.x, z - at.z) + Math.abs(y - at.y) * 0.5
          if (away < from || away >= best) continue
          best = away
          spot = { x, y, z, yaw: this.#along(points, i, yaw) }
        }
      if (!spot || best > NEARBY) return null
      if (this.#ashore(physics, at, spot) && this.#clear(physics, spot, ignore)) return spot
      from = best + STEPS
    }
    return null
  }

  #ashore(physics: Physics, from: Vec, to: Haven) {
    let wet = 0
    for (let i = 1; i < WADES; i++) if (this.#deep(physics, from.x + ((to.x - from.x) * i) / WADES, from.z + ((to.z - from.z) * i) / WADES)) wet++
    return wet < 2
  }

  #along(points: number[][], i: number, yaw: number) {
    const [ax, , az] = points[Math.max(0, i - 2)]
    const [bx, , bz] = points[Math.min(points.length - 1, i + 2)]
    const turn = Math.atan2(ax - bx, az - bz)
    return Math.cos(turn - yaw) < 0 ? Math.atan2(-Math.sin(turn), -Math.cos(turn)) : turn
  }

  forget() {
    this.#havens.length = this.#moorings.length = 0
    this.#since = Infinity
  }

  #clear(physics: Physics, spot: Haven, ignore: number) {
    const { ground } = physics
    const { x, y, z } = spot
    if (y - ground.height(x, z) < 0.6 && Math.max(Math.abs(ground.height(x - 1.5, z) - ground.height(x + 1.5, z)), Math.abs(ground.height(x, z - 1.5) - ground.height(x, z + 1.5))) > 1.2) return false
    return !!physics.cast(vec(x, y + 2.4, z), vec(0, -1, 0), 3.2, 'solid', ignore) && this.#roomy(physics, spot, ignore)
  }

  #roomy(physics: Physics, { x, y, z }: Haven, ignore: number) {
    const from = vec(x, y + 2.4, z)
    const way = vec(0, -1, 0)
    if ((physics.cast(from, way, 2.1, 'solid', ignore)?.distance ?? 9) < 2.1) return false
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
    for (const points of physics.roads)
      for (let i = 1; i < points.length - 1; i++) if (Math.hypot(points[i][0] - x, points[i][2] - z) < BESIDE && Math.abs(points[i][1] - y) < STEPS / 2) return { x, y, z, yaw: this.#along(points, i, yaw) }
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
    this.#rest = this.#calm = this.#trouble = this.#tries = this.leaps = 0
  }

  #settle(at: Vec) {
    this.#gone(this.#anchor, at, 0)
    this.#gone(this.#pocket, at, 0)
    this.#ahead = this.#back = this.#pushing = this.#hanging = this.#tilted = 0
  }
}
