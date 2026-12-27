import { tone, type Mood } from '../../sky/moods.ts'
import { ease, settle } from '../maths.ts'

export const PITCH: Partial<Mood> = {
  sun: tone('#cbbcf4', 1.45),
  shadeLow: tone('#322a74', 0.62),
  shadeHigh: tone('#7a72c0', 0.62),
  crease: tone('#4a2f92'),
  rim: tone('#ffb08a', 0.34),
  zenith: tone('#0f0e2a'),
  middle: tone('#2b2750'),
  skyline: tone('#5d4a78'),
  halo: tone('#a8544a'),
  below: tone('#1c1a3a'),
  cloudTop: tone('#6b5a8c'),
  cloudLow: tone('#241d44'),
  orb: tone('#e8b79a', 1),
  lamp: 1,
  veil: 0.34,
  stars: 0.25,
  aurora: 0,
  haze: 0.0021,
  hazeHeight: 46,
  hazeTint: tone('#c8b8e0'),
  saturation: 1.02,
  contrast: 1.06,
  vignette: 0.26,
  shafts: 0
}

const SHORE = 398
const OPEN = 46
const RATE = 0.55

interface Canopy {
  readonly spells: { mood: Partial<Mood>; weight: number }[]
}

export class Pall {
  readonly own = { mood: PITCH, weight: 0 }
  readonly #sky: Canopy | null
  #cast = false
  #sea = 0

  constructor(sky: Canopy | null | undefined) {
    this.#sky = sky ?? null
  }

  step(dt: number, x: number, z: number, afloat: boolean, aloft: boolean, menace: number) {
    if (!this.#sky) return
    const { own } = this
    if (!aloft) this.#sea += ((afloat ? 1 : 0.25) - this.#sea) * settle(0.8, dt)
    const goal = menace * this.#sea * ease((Math.hypot(x, z) - SHORE) / OPEN)
    own.weight += (goal - own.weight) * settle(RATE, dt)
    if (goal === 0 && own.weight < 0.003) own.weight = 0
    this.#show(own.weight > 0)
  }

  #show(wanted: boolean) {
    if (wanted === this.#cast) return
    this.#cast = wanted
    const { spells } = this.#sky!
    if (wanted) spells.push(this.own)
    else {
      const at = spells.indexOf(this.own)
      if (at >= 0) spells.splice(at, 1)
    }
  }

  dispose() {
    this.own.weight = 0
    if (this.#sky) this.#show(false)
  }
}
