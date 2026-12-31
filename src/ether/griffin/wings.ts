import { attitude, clamp, ease } from '../../wings/math.ts'
import { multiply, type Bones } from '../bones.ts'

const ARM = ['wing', 'elbow', 'wrist'] as const
const own = new Float32Array(4)
const turn = new Float32Array(4)

interface Quill {
  bone: number
  row: number
  side: number
  hand: number
  order: number
  axis: [number, number]
}

export class Wings {
  fold = 1
  lift = 0
  sweep = 0
  twist = 0
  hand = 0
  load = 0
  fan = 0
  #bones: Bones
  readonly #rows: Float32Array
  #arms: { bone: number; row: number; side: number; part: number }[] = []
  #quills: Quill[] = []

  constructor(bones: Bones, fold: number[][], quills: number[][]) {
    this.#bones = bones
    const angles = new Float32Array(fold.length * 4)
    const place = new Map(fold.map(([bone], i) => [bone, i]))
    fold.forEach(([, x, y, z, w], i) => {
      const sign = w < 0 ? -1 : 1
      const half = Math.acos(clamp(w * sign, -1, 1))
      const s = Math.sin(half) || 1
      angles.set([(x * sign) / s, (y * sign) / s, (z * sign) / s, half], i * 4)
    })
    this.#rows = angles
    for (const side of [1, -1]) {
      const mark = side > 0 ? 'R' : 'L'
      ARM.forEach((name, part) => {
        const bone = bones.index(name + mark)
        this.#arms.push({ bone, row: place.get(bone)!, side, part })
      })
    }
    for (const [bone, x, , z] of quills) {
      const name = bones.names[bone]
      const hand = name.startsWith('prime') ? 1 : 0
      const long = Math.hypot(x, z) || 1
      this.#quills.push({ bone, row: place.get(bone)!, side: name.endsWith('R') ? 1 : -1, hand, order: Number(name.replace(/\D/g, '')) / 6, axis: [-z / long, x / long] })
    }
  }

  #closed(row: number, k: number) {
    const rows = this.#rows
    const i = row * 4
    const half = rows[i + 3] * k
    const s = Math.sin(half)
    own[0] = rows[i] * s
    own[1] = rows[i + 1] * s
    own[2] = rows[i + 2] * s
    own[3] = Math.cos(half)
  }

  pose() {
    const bones = this.#bones
    const { lift, sweep, twist, hand, load, fan } = this
    const shut = clamp(this.fold, 0, 1)
    for (const { bone, row, side, part } of this.#arms) {
      this.#closed(row, part ? ease(0, 1, shut) : shut)
      const roll = (part === 0 ? lift : part === 1 ? hand * 0.5 : hand * 0.62) * side * (1 - shut * (part ? 1 : 0.55))
      attitude(part ? 0 : sweep * side, part ? 0 : twist, roll, turn)
      multiply(turn, 0, own, 0, bones.q, bone * 4)
      bones.hang(bone)
    }
    for (const { bone, row, side, hand: far, order, axis } of this.#quills) {
      this.#closed(row, ease(0, 1, clamp(shut * 1.25 - (far ? 0.12 + order * 0.13 : 0.06), 0, 1)))
      const bend = (load * (far ? 0.16 + order * 0.2 : 0.09) + 0.03) * (1 - shut)
      const spread = fan * far * (order - 0.4) * 0.22 * side * (1 - shut)
      const s = Math.sin(bend / 2)
      turn[0] = axis[0] * s
      turn[1] = Math.sin(spread / 2)
      turn[2] = axis[1] * s
      turn[3] = Math.sqrt(Math.max(0, 1 - turn[0] * turn[0] - turn[1] * turn[1] - turn[2] * turn[2]))
      multiply(turn, 0, own, 0, bones.q, bone * 4)
      bones.hang(bone)
    }
  }
}

export const beat = (phase: number) => {
  const p = phase - Math.floor(phase)
  return p < 0.44 ? Math.cos((p / 0.44) * Math.PI) : -Math.cos(((p - 0.44) / 0.56) * Math.PI)
}
export const press = (phase: number) => {
  const p = phase - Math.floor(phase)
  return p < 0.44 ? Math.sin((p / 0.44) * Math.PI) : -0.45 * Math.sin(((p - 0.44) / 0.56) * Math.PI)
}
