import type { Surface, WheelState } from '../types.ts'
import { ease } from './springs.ts'

type Heap = Partial<Record<Surface, readonly [rate: number, most: number]>>

const MUD: Heap = { mud: [0.04, 0.36], dirt: [0.014, 0.25], grass: [0.004, 0.15], wetsand: [0.004, 0.15] }
const SAND: Heap = { sand: [0.022, 0.36], wetsand: [0.012, 0.28], dirt: [0.003, 0.14] }
const SNOW: Heap = { snow: [0.03, 0.44], ice: [0.008, 0.28] }
const HEAPS = [MUD, SAND, SNOW]
const FALLING = [0.014, 0.44] as const

const pile = (value: number, gain: number, most: number) => (gain <= 0 || value >= most ? value : most - (most - value) * Math.exp(-gain / most))

export class DirtMeter {
  mud = 0
  sand = 0
  snow = 0
  damp = 0
  #gain = [0, 0, 0]
  #most = [0, 0, 0]

  set(values: { mud?: number; sand?: number; snow?: number; damp?: number }) {
    Object.assign(this, values)
  }

  step(dt: number, wheels: WheelState[], pace: number, submerged: number, snowing: number, rain: number) {
    const drive = Math.min(1, pace / 9)
    const gain = this.#gain.fill(0)
    const most = this.#most.fill(0)
    if (snowing > 0) [gain[2], most[2]] = [snowing * FALLING[0], FALLING[1]]
    let wash = submerged > 0.04 ? 1.4 : 0
    for (const wheel of wheels) {
      if (!wheel.contact) continue
      const stir = drive * (1 + wheel.slip * 1.6)
      for (let i = 0; i < HEAPS.length; i++) {
        const layer = HEAPS[i][wheel.surface]
        if (!layer) continue
        gain[i] += layer[0] * stir
        most[i] = Math.max(most[i], layer[1])
      }
      if (wheel.surface === 'water') wash = Math.max(wash, 0.7 * drive)
    }
    const [mud, sand, snow] = gain
    const rinse = Math.exp(-dt * (wash + rain * 0.07))
    const shed = (left: number, rate: number) => (left > 0 ? 1 : Math.exp(-dt * drive * rate))
    const melt = Math.exp(-dt * (snowing > 0.3 ? 0 : 0.05 + drive * 0.04))
    this.mud = pile(this.mud * rinse * shed(mud, 0.016), mud * dt, most[0])
    this.sand = pile(this.sand * rinse * shed(sand, 0.03), sand * dt, most[1])
    this.snow = pile(this.snow * rinse * melt, snow * dt, most[2])
    this.damp += ((wash > 0 ? 1 : rain * 0.7) - this.damp) * ease(wash > 0 ? 6 : 0.12, dt)
  }
}
