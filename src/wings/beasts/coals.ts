import type { Puppet } from '../../life/skin/puppet.ts'
import type { Quarry } from '../../hunt/pact.ts'
import { Extra } from '../draw/extra.ts'
import { twist } from '../draw/turn.ts'
import { TAU, clamp, seeded } from '../math.ts'
import type { Realm } from './realm.ts'

const COUNT = 6
const PULL = 9.2
const LIFE = 5
const DECK = 2.6

interface Coal {
  extra: Extra
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  age: number
  size: number
  power: number
  target: Quarry | null
  tail: number
  live: boolean
}

const spot = { x: 0, y: 0, z: 0 }

export class Coals {
  readonly coals: Coal[] = Array.from({ length: COUNT }, () => ({ extra: new Extra('coal', 0), x: 0, y: -1e4, z: 0, vx: 0, vy: 0, vz: 0, age: 0, size: 1, power: 1, target: null, tail: 0, live: false }))
  readonly random = seeded(4447)
  #realm: Realm
  #time = 0
  #tail = 0

  constructor(realm: Realm) {
    this.#realm = realm
  }

  spit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, power: number, target: Quarry | null) {
    const coal = this.coals.find(({ live }) => !live)
    if (!coal) return
    Object.assign(coal, { x, y, z, vx, vy, vz, size, power, target, age: 0, tail: 0, live: true })
    const { mist } = this.#realm
    for (let i = 0; i < 5; i++) mist.spark(x, y, z, vx * 0.4 + (this.random() - 0.5) * 5, vy * 0.4 + (this.random() - 0.2) * 4, vz * 0.4 + (this.random() - 0.5) * 5, 0.28, 0.6)
    this.#realm.sound('ember', x, y, z, 0.9, 0.62, 40)
  }

  lob(x: number, y: number, z: number, tx: number, ty: number, tz: number, time: number, size: number, power: number, target: Quarry | null = null) {
    this.spit(x, y, z, (tx - x) / time, (ty - y) / time + PULL * time * 0.5, (tz - z) / time, size, power, target)
  }

  update(dt: number) {
    const { mist, field, joined, calm } = this.#realm
    this.#time += dt
    for (const coal of this.coals) {
      if (!coal.live) continue
      coal.age += dt
      coal.vy -= PULL * dt
      coal.x += coal.vx * dt
      coal.y += coal.vy * dt
      coal.z += coal.vz * dt
      coal.tail -= dt
      if (coal.tail < 0) {
        coal.tail = calm ? 0.09 : 0.045
        mist.spark(coal.x, coal.y, coal.z, coal.vx * 0.15 + (this.random() - 0.5) * 1.6, coal.vy * 0.15 + 0.6, coal.vz * 0.15 + (this.random() - 0.5) * 1.6, 0.16 + this.random() * 0.2, 0.7 + this.random() * 0.5, 0, 2)
      }
      const { target } = coal
      if (target?.sound && coal.y < target.y + DECK + target.radius * 0.1 && Math.hypot(coal.x - target.x, coal.z - target.z) < target.radius) {
        spot.x = coal.x
        spot.y = Math.max(coal.y, target.y + 0.8)
        spot.z = coal.z
        target.hit('fire', spot, coal.power)
        this.#burst(coal, spot.y, false)
        continue
      }
      const floor = field.floor(coal.x, coal.z)
      const over = coal.y - floor < 20 ? field.cover(coal.x, coal.z, 0.5) : 0
      if (coal.y < floor + (over < 40 ? over : 0) + 0.2) {
        const wet = floor < 0.05 && over < 0.1
        this.#burst(coal, floor + (over < 40 ? over : 0), wet)
        if (!wet) joined?.physics?.dynamics?.blast({ x: coal.x, y: floor + 0.3, z: coal.z }, 3.4, 4.2)
      } else if (coal.age > LIFE) coal.live = false
    }
  }

  #burst(coal: Coal, y: number, wet: boolean) {
    const { mist, calm } = this.#realm
    const { x, z, size } = coal
    coal.live = false
    const many = calm ? 7 : 15
    for (let i = 0; i < many; i++) {
      const turn = ((i + this.random() * 0.6) / many) * TAU
      const out = (3.2 + this.random() * 5.4) * size
      mist.spark(x, y + 0.4, z, Math.cos(turn) * out, 4 + this.random() * 7 * size, Math.sin(turn) * out, 0.26 + this.random() * 0.3, 0.9 + this.random() * 0.8, 0, 9)
    }
    if (wet) {
      mist.crown(x, 0, z, 1.5 * size, 2.6 * size, 0.9)
      for (let i = 0; i < 2; i++) mist.ring(x, 0, z, 0.7, 4.4 * size + i * 2, 1.4 + i * 0.5, i * 0.14)
      for (let i = 0; i < 5; i++) mist.puff(x + (this.random() - 0.5) * 1.6, y + 0.4 + i * 0.3, z + (this.random() - 0.5) * 1.6, (this.random() - 0.5) * 1.4, 2.4 + i * 0.7, (this.random() - 0.5) * 1.4, 1.4 + this.random() * 1.1, 1.5 + i * 0.25, i * 0.07)
      this.#realm.sound('splash', x, y, z, 0.7, 0.8, 34)
      this.#realm.sound('ember', x, y, z, 0.8, 1.3, 34)
    } else {
      for (let i = 0; i < 3; i++) mist.ash(x, y + 0.6, z, (this.random() - 0.5) * 3, 2.2, (this.random() - 0.5) * 3, 1.7 * size + this.random(), 0.55 + i * 0.12, 0, true)
      for (let i = 0; i < 4; i++) mist.ash(x, y + 0.8, z, (this.random() - 0.5) * 3.2, 2.6 + i * 0.5, (this.random() - 0.5) * 3.2, 1.6 * size + this.random() * 1.2, 1.3 + i * 0.25, 0.1 + i * 0.05)
      this.#realm.sound('thump', x, y, z, 0.8, 0.8, 36)
      this.#realm.sound('ember', x, y, z, 0.7, 0.8, 34)
    }
  }

  #bend = (puppet: Puppet) => {
    const t = this.#time * 13 + this.#tail
    twist(puppet, 1, Math.sin(t) * 0.2, Math.cos(t * 0.8) * 0.2, 0)
    twist(puppet, 2, Math.sin(t - 1.3) * 0.34, Math.cos(t * 0.8 - 1.2) * 0.34, 0)
  }

  show() {
    const { stage } = this.#realm
    this.coals.forEach((coal, i) => {
      if (!coal.live) return
      const flat = Math.hypot(coal.vx, coal.vz)
      const grown = clamp(coal.age * 7 + 0.3, 0, 1)
      this.#tail = i * 2.1
      stage.draw(coal.extra, coal.x, coal.y, coal.z, coal.size * grown * (1 + Math.sin(this.#time * 31 + i) * 0.06), Math.atan2(-coal.vx, -coal.vz), Math.atan2(coal.vy, flat), this.#time * 5 + i, this.#bend)
    })
  }
}
