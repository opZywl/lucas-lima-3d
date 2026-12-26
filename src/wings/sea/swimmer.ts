import { Extra, type Pose } from '../draw/extra.ts'
import { Lids } from '../draw/lids.ts'
import type { Stage } from '../draw/stage.ts'
import { twist } from '../draw/turn.ts'
import { seeded } from '../math.ts'

export const SWIM_BONES = ['chest', 'neck', 'head', 'jaw', 'tail1', 'tail2', 'fluke', 'tail', 'finR', 'finL', 'tipR', 'tipL', 'hindR', 'hindL'] as const
export type SwimBones = Record<(typeof SWIM_BONES)[number], number>
export type Fish = 'dolphin' | 'whale' | 'turtle'

const HALF: Record<Fish, number> = { dolphin: 1.3, whale: 7, turtle: 0 }
const SIDES = [1, -1]

export class Swimmer {
  readonly extra: Extra
  readonly bones: SwimBones
  readonly half: number
  x = 0
  y = -99
  z = 0
  size = 1
  yaw = 0
  pitch = 0
  roll = 0
  arch = 0
  curl = 0
  beat = 0
  phase = 0
  raise = 0
  sweep = 0
  twist = 0
  flex = 0
  fluke = 0
  kick = 0
  nod = 0
  turn = 0
  lopRaise = 0
  flick = 0
  rear = 0
  jaw = 0
  #lids: Lids

  constructor(kin: Fish, bones: SwimBones, index: number) {
    this.extra = new Extra(kin, index)
    this.bones = bones
    this.half = HALF[kin]
    this.#lids = new Lids(seeded(index * 131 + 17))
  }

  blink(dt: number) {
    this.extra.shut = this.#lids.tick(dt) || -0.25 * this.jaw
  }

  show(stage: Stage) {
    stage.draw(this.extra, this.x, this.y, this.z, this.size, this.yaw, this.pitch, this.roll, this.#pose)
  }

  #pose: Pose = (puppet) => {
    const { bones: b, beat, phase, nod, turn, raise, lopRaise } = this
    const bow = this.arch * this.half
    const bend = this.curl * this.half
    twist(puppet, b.chest, -bow * 0.45 - beat * 0.5 * Math.sin(phase + 0.7), bend * 0.45, 0)
    twist(puppet, b.neck, nod * 0.5, turn * 0.5, 0)
    twist(puppet, b.head, -bow * 0.3 + beat * 0.35 * Math.sin(phase + 1.3) + nod * 0.5, bend * 0.35 + turn * 0.5, 0)
    twist(puppet, b.jaw, -this.jaw, 0, 0)
    twist(puppet, b.tail1, bow * 0.42 + beat * 1.3 * Math.sin(phase), -bend * 0.45, 0)
    twist(puppet, b.tail2, bow * 0.34 + beat * 1.7 * Math.sin(phase - 0.9) + this.flick, -bend * 0.4, 0)
    twist(puppet, b.fluke, this.fluke, -bend * 0.2, 0)
    twist(puppet, b.tail, 0, -this.rear * 0.6, 0)
    for (const side of SIDES) {
      const right = side > 0
      const fin = right ? b.finR : b.finL
      const hind = right ? b.hindR : b.hindL
      twist(puppet, fin, this.twist, 0, 0)
      twist(puppet, fin, 0, -side * this.sweep, 0)
      twist(puppet, fin, 0, 0, side * raise + lopRaise)
      twist(puppet, right ? b.tipR : b.tipL, this.twist * 0.5, 0, side * this.flex)
      twist(puppet, hind, 0, -side * 0.15 + this.kick * 0.7 + this.rear * 0.5, side * this.kick * 0.5)
    }
  }
}
