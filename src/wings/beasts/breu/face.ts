import type { Puppet } from '../../../life/skin/puppet.ts'
import { EYE, LOOK } from '../../draw/signs.ts'
import { twist } from '../../draw/turn.ts'

const OUT = [0.5001, 0.13, -0.8562]
const LONG = Math.hypot(OUT[0], OUT[2])
const LAT = [OUT[2] / LONG, 0, -OUT[0] / LONG]
const UP = [OUT[1] * LAT[2], OUT[2] * LAT[0] - OUT[0] * LAT[2], -OUT[1] * LAT[0]]
const FALL = 1.24
const RISE = 0.74
const WANDER = 0.34
const NAMES = ['brow', 'lidu', 'lidd', 'lip'] as const
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))

export class Face {
  shut = 0
  squint = 0
  slant = 0
  brow = 0
  jaw = 0
  grin = 0
  snarl = 0
  pupil = 0.6
  glow = 1
  size = 1
  readonly wink = [0, 0]
  readonly gaze = [0, 0, -1]
  #bones: number[][] = []
  #jaw = -1

  bind(find: (name: string) => number) {
    this.#bones = ['R', 'L'].map((side) => NAMES.map((name) => find(name + side)))
    this.#jaw = find('jaw')
  }

  pose(puppet: Puppet) {
    const { squint, slant, brow, grin, snarl, jaw } = this
    for (let k = 0; k < 2; k++) {
      const s = k ? -1 : 1
      const [ridge, upper, lower, lip] = this.#bones[k]
      const close = clamp(this.shut + this.wink[k], 0, 1)
      const drop = clamp(close * FALL + (1 - close) * (Math.max(0, slant) * 0.4 + squint * 0.14 - brow * 0.12), -0.16, FALL)
      const lift = clamp(close * RISE + (1 - close) * squint * 0.52, 0, RISE)
      const lean = (1 - close) * slant * 0.42
      twist(puppet, upper, LAT[0] * drop + OUT[0] * lean, (LAT[1] * drop + OUT[1] * lean) * s, (LAT[2] * drop + OUT[2] * lean) * s)
      twist(puppet, lower, -LAT[0] * lift, -LAT[1] * lift * s, -LAT[2] * lift * s)
      twist(puppet, ridge, brow * 0.2 - Math.max(0, slant) * 0.26 - close * 0.1, 0, (slant * 0.3 - brow * 0.06) * s)
      twist(puppet, lip, 0.1 * snarl + grin * 0.34, 0, (0.24 * grin + 0.3 * snarl) * s)
    }
    if (jaw) twist(puppet, this.#jaw, -jaw, 0, 0)
  }

  write(signs: Float32Array) {
    const [x, y, z] = this.gaze
    const { pupil } = this
    const wide = (0.075 + 0.37 * pupil) * this.size
    const tall = (0.6 - 0.14 * pupil) * this.size
    for (let k = 0; k < 2; k++) {
      const s = k ? -1 : 1
      const a = x * s * LAT[0] + y * LAT[1] + z * LAT[2]
      const b = x * s * UP[0] + y * UP[1] + z * UP[2]
      const c = x * s * OUT[0] + y * OUT[1] + z * OUT[2]
      const long = Math.hypot(a, b) || 1
      const reach = c > 0 ? Math.min(WANDER, long) : WANDER
      const at = EYE + k * 4
      signs[at] = (a / long) * reach
      signs[at + 1] = (b / long) * reach * 0.8
      signs[at + 2] = wide
      signs[at + 3] = tall
    }
    signs[LOOK] = this.glow
  }
}
