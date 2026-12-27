import type { Player, Troupe } from '../draw/troupe.ts'
import { TAU, mix, settle, type Random } from '../maths.ts'

export type BitPart = 'plank' | 'splinter' | 'board' | 'plate' | 'bucket' | 'spoon' | 'bar' | 'ball' | 'rag'

interface Bit {
  player: Player
  live: boolean
  vx: number
  vy: number
  vz: number
  sx: number
  sy: number
  sz: number
  age: number
  life: number
  wet: boolean
  size: number
  floats: boolean
}

export interface Floor {
  water(x: number, z: number): number
  ground(x: number, z: number): number
}

const FALL = 15
const PARTS: Record<BitPart, readonly string[]> = { plank: ['plank'], splinter: ['splinter'], board: ['board'], plate: ['plate'], bucket: ['bucket'], spoon: ['spoon'], bar: ['bar'], ball: ['ball'], rag: ['rag'] }
const HEAVY = new Set<BitPart>(['plate', 'bar', 'ball'])

export class Bits {
  readonly #bits: Bit[] = []
  readonly #floor: Floor
  readonly #random: Random
  readonly #splash: (x: number, y: number, z: number, power: number) => void
  #next = 0

  constructor(troupe: Troupe, count: number, floor: Floor, random: Random, splash: (x: number, y: number, z: number, power: number) => void) {
    this.#floor = floor
    this.#random = random
    this.#splash = splash
    for (let i = 0; i < count; i++) {
      const player = troupe.cast('debris', 'patrol0', { shown: PARTS.plank, far: 210, fine: 40 })
      player.hidden = true
      this.#bits.push({ player, live: false, vx: 0, vy: 0, vz: 0, sx: 0, sy: 0, sz: 0, age: 0, life: 1, wet: false, size: 1, floats: true })
    }
  }

  get live() {
    let count = 0
    for (const bit of this.#bits) if (bit.live) count++
    return count
  }

  toss(part: BitPart, x: number, y: number, z: number, vx: number, vy: number, vz: number, size = 1, life = 7) {
    const random = this.#random
    const bit = this.#bits[this.#next]
    this.#next = (this.#next + 1) % this.#bits.length
    const { player } = bit
    player.shown = PARTS[part]
    player.hidden = false
    player.at(x, y, z, random() * TAU, random() * TAU, random() * TAU)
    player.scale = size
    bit.size = size
    bit.live = true
    bit.vx = vx
    bit.vy = vy
    bit.vz = vz
    bit.sx = (random() - 0.5) * 14
    bit.sy = (random() - 0.5) * 9
    bit.sz = (random() - 0.5) * 14
    bit.age = 0
    bit.life = life * (0.8 + random() * 0.4)
    bit.wet = false
    bit.floats = !HEAVY.has(part)
    return player
  }

  step(dt: number) {
    for (const bit of this.#bits) {
      if (!bit.live) continue
      const { player } = bit
      bit.age += dt
      if (bit.age > bit.life) {
        bit.live = false
        player.hidden = true
        continue
      }
      const water = this.#floor.water(player.x, player.z)
      const ground = this.#floor.ground(player.x, player.z)
      const sea = water > ground
      const level = sea ? water : ground + 0.08
      if (bit.wet) {
        const calm = settle(2.4, dt)
        bit.vx *= 1 - calm
        bit.vz *= 1 - calm
        player.x += bit.vx * dt
        player.z += bit.vz * dt
        const down = bit.floats || !sea ? 0 : (bit.age - bit.life * 0.3) * 1.4
        player.y = mix(player.y, level - Math.max(0, down), settle(6, dt))
        player.yaw += bit.sy * 0.1 * dt
        const flat = settle(3.2, dt)
        player.pitch = mix(player.pitch, sea ? Math.sin(bit.age * 1.7 + bit.sx) * 0.12 : 0, flat)
        player.roll = mix(player.roll, sea ? Math.cos(bit.age * 1.4 + bit.sz) * 0.12 : 0, flat)
        player.scale = bit.size * Math.min(1, (bit.life - bit.age) * 1.2)
        continue
      }
      bit.vy -= FALL * dt
      player.x += bit.vx * dt
      player.y += bit.vy * dt
      player.z += bit.vz * dt
      player.pitch += bit.sx * dt
      player.yaw += bit.sy * dt
      player.roll += bit.sz * dt
      if (player.y < level && bit.vy < 0) {
        if (sea) {
          bit.wet = true
          this.#splash(player.x, water, player.z, 0.35 * bit.size)
        } else if (bit.vy < -2.4) {
          player.y = level
          bit.vy *= -0.35
          bit.vx *= 0.6
          bit.vz *= 0.6
          bit.sx *= 0.5
          bit.sz *= 0.5
        } else bit.wet = true
      }
      if (bit.wet) {
        player.pitch = Math.atan2(Math.sin(player.pitch), Math.cos(player.pitch))
        player.roll = Math.atan2(Math.sin(player.roll), Math.cos(player.roll))
      }
    }
  }
}
