import { TAU, clamp, ease } from '../wings/math.ts'

export interface Ring {
  on: boolean
  x: number
  y: number
  z: number
  dx: number
  dy: number
  dz: number
  age: number
  power: number
  tag: number
  hit: boolean
}

export interface Leaf {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  yaw: number
  roll: number
  spin: number
  size: number
  still: boolean
}

export const SPEED = 23
export const LIFE = 1.15
export const RINGS = 6

export const ringSize = (age: number) => 0.7 + 5.4 * (1 - Math.exp(-age * 2.1))
export const ringShow = (age: number) => ease(0, 0.06, age) * (1 - ease(LIFE * 0.45, LIFE, age))

export class Air {
  readonly rings: Ring[] = Array.from({ length: RINGS }, () => ({ on: false, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: -1, age: 0, power: 1, tag: 0, hit: false }))
  readonly leaves: Leaf[]
  busy = 0
  readonly #ground: (x: number, z: number) => number
  #next = 0

  constructor(count: number, center: { x: number; z: number }, room: number, ground: (x: number, z: number) => number, random: () => number) {
    this.#ground = ground
    this.leaves = Array.from({ length: count }, () => {
      const a = random() * TAU
      const d = Math.sqrt(random()) * (room - 1.5)
      const x = center.x + Math.cos(a) * d
      const z = center.z + Math.sin(a) * d
      return { x, y: ground(x, z) + 0.05, z, vx: 0, vy: 0, vz: 0, yaw: random() * TAU, roll: 0, spin: random() * 2 - 1, size: 0.75 + random() * 0.7, still: true }
    })
  }

  ring(tag: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, power: number) {
    const ring = this.rings[this.#next]
    this.#next = (this.#next + 1) % RINGS
    ring.on = true
    ring.x = x
    ring.y = y
    ring.z = z
    ring.dx = dx
    ring.dy = dy
    ring.dz = dz
    ring.age = 0
    ring.power = power
    ring.tag = tag
    ring.hit = false
  }

  gust(x: number, y: number, z: number, power: number, reach = 3.2) {
    for (const leaf of this.leaves) {
      const dx = leaf.x - x
      const dy = leaf.y - y
      const dz = leaf.z - z
      const d = Math.hypot(dx, dy * 0.5, dz)
      if (d > reach) continue
      const k = (1 - d / reach) * power
      leaf.still = false
      leaf.vx = (dx / (d + 0.3)) * k * 4
      leaf.vz = (dz / (d + 0.3)) * k * 4
      leaf.vy = k * 5
    }
  }

  step(dt: number, x: number, y: number, z: number): Ring | null {
    let struck: Ring | null = null
    for (const ring of this.rings) {
      if (!ring.on) continue
      const before = ring.age * SPEED
      ring.age += dt
      if (ring.age > LIFE) {
        ring.on = false
        continue
      }
      const front = ring.age * SPEED
      const wide = ringSize(ring.age)
      const show = ringShow(ring.age)
      for (const leaf of this.leaves) {
        const lx = leaf.x - ring.x
        const ly = leaf.y - ring.y
        const lz = leaf.z - ring.z
        const along = lx * ring.dx + ly * ring.dy + lz * ring.dz
        if (along <= before || along > front) continue
        const off = Math.hypot(lx - ring.dx * along, ly - ring.dy * along, lz - ring.dz * along)
        if (off > wide + 1.6) continue
        const k = ring.power * (0.4 + 0.6 * show)
        leaf.still = false
        leaf.vx = ring.dx * 8 * k + (leaf.size - 1.1) * 4
        leaf.vy = (4 + leaf.size * 2.4) * k
        leaf.vz = ring.dz * 8 * k + leaf.spin * 2
        leaf.spin = clamp(leaf.spin * 3, -7, 7)
      }
      if (ring.hit) continue
      const cx = x - ring.x
      const cy = y - ring.y
      const cz = z - ring.z
      const along = cx * ring.dx + cy * ring.dy + cz * ring.dz
      if (along < 0 || along > front || along < before - 2.5) continue
      if (Math.hypot(cx - ring.dx * along, cy - ring.dy * along, cz - ring.dz * along) > wide + 1.5) continue
      ring.hit = true
      struck = ring
    }
    this.busy = 0
    for (const leaf of this.leaves) {
      if (leaf.still) continue
      this.busy++
      const drag = Math.exp(-1.7 * dt)
      const flutter = Math.sin(leaf.yaw * 3 + leaf.roll) * 2.2
      leaf.vx = leaf.vx * drag + Math.cos(leaf.yaw) * flutter * dt
      leaf.vz = leaf.vz * drag + Math.sin(leaf.yaw) * flutter * dt
      leaf.vy = Math.max(-1.7, leaf.vy * Math.exp(-0.9 * dt) - 6.2 * dt)
      leaf.x += leaf.vx * dt
      leaf.y += leaf.vy * dt
      leaf.z += leaf.vz * dt
      leaf.yaw += leaf.spin * dt * 1.4
      leaf.roll += (leaf.spin * 2.2 + leaf.vy * 0.6) * dt
      const floor = this.#ground(leaf.x, leaf.z) + 0.05
      if (leaf.y < floor && leaf.vy < 0) {
        leaf.y = floor
        leaf.vx *= 0.4
        leaf.vz *= 0.4
        leaf.vy = 0
        leaf.roll = Math.round(leaf.roll / Math.PI) * Math.PI
        if (Math.hypot(leaf.vx, leaf.vz) < 0.4) {
          leaf.still = true
          leaf.spin = clamp(leaf.spin, -1, 1)
        }
      }
    }
    return struck
  }
}
