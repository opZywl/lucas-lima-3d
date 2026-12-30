import type { Puppet } from '../../../life/skin/puppet.ts'
import { EYE, LOOK } from '../../draw/signs.ts'
import { twist } from '../../draw/turn.ts'

const OUT = [0.5985, -0.0698, -0.7981]
const SLANT = 0.4712
const FLAT = Math.hypot(OUT[0], OUT[2])
const ASIDE = [OUT[2] / FLAT, 0, -OUT[0] / FLAT]
const RISE_UP = [OUT[1] * ASIDE[2], OUT[2] * ASIDE[0] - OUT[0] * ASIDE[2], -OUT[1] * ASIDE[0]]
const LAT = ASIDE.map((v, i) => v * Math.cos(SLANT) - RISE_UP[i] * Math.sin(SLANT))
const FALL = 0.185
const RISE = 0.108
const WANDER = 0.33
const NAMES = ['brow', 'lidu', 'lidd', 'lip', 'cheek'] as const
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))

export class Face {
  shut = 0
  squint = 0
  slant = 0
  brow = 0
  jaw = 0
  grin = 0
  snarl = 0
  perk = 0
  pupil = 0.3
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
    const { squint, slant, brow, grin, snarl, jaw, perk } = this
    const frown = Math.max(0, slant)
    for (let k = 0; k < 2; k++) {
      const s = k ? -1 : 1
      const [ridge, upper, lower, lip, cheek] = this.#bones[k]
      const close = clamp(this.shut + this.wink[k], 0, 1)
      const drop = clamp(close * FALL + (1 - close) * (frown * 0.016 + squint * 0.075 - brow * 0.02), -0.05, FALL)
      const lift = clamp(close * RISE + (1 - close) * (squint * 0.05 + snarl * 0.022), 0, RISE)
      const lean = (1 - close) * slant * 0.05
      twist(puppet, upper, LAT[0] * drop + OUT[0] * lean, (LAT[1] * drop + OUT[1] * lean) * s, (LAT[2] * drop + OUT[2] * lean) * s)
      twist(puppet, lower, -LAT[0] * lift, -LAT[1] * lift * s, -LAT[2] * lift * s)
      twist(puppet, ridge, brow * 0.07 - frown * 0.05 - close * 0.03, 0, (slant * 0.045 - brow * 0.02) * s)
      twist(puppet, lip, 0.1 * snarl + (k ? 0.3 : 0.1) * grin, 0, 0)
      twist(puppet, cheek, perk * 0.12, -(perk * 0.24 + snarl * 0.08) * s, perk * 0.06 * s)
    }
    if (jaw) twist(puppet, this.#jaw, -jaw, 0, 0)
  }

  write(signs: Float32Array) {
    const [x, y, z] = this.gaze
    const { pupil } = this
    const wide = (0.05 + 0.07 * clamp(pupil, 0, 1)) * this.size
    const tall = (0.32 - 0.05 * clamp(pupil, 0, 1)) * this.size
    for (let k = 0; k < 2; k++) {
      const s = k ? -1 : 1
      const at = EYE + k * 4
      signs[at] = clamp(x * s * ASIDE[0] + z * ASIDE[2], -WANDER, WANDER)
      signs[at + 1] = clamp(y * 0.3, -0.1, 0.1)
      signs[at + 2] = wide
      signs[at + 3] = tall
    }
    signs[LOOK] = this.glow
  }
}
