import type { Surface, WheelState } from '../types.ts'
import { ease } from './springs.ts'

const MUD: Partial<Record<Surface, number>> = { mud: 0.11, dirt: 0.03, grass: 0.009, wetsand: 0.008 }
const SAND: Partial<Record<Surface, number>> = { sand: 0.06, wetsand: 0.025, dirt: 0.006 }
const SNOW: Partial<Record<Surface, number>> = { snow: 0.07, ice: 0.016 }

export class DirtMeter {
  mud = 0
  sand = 0
  snow = 0
  damp = 0

  set(values: { mud?: number; sand?: number; snow?: number; damp?: number }) {
    Object.assign(this, values)
  }

  step(dt: number, wheels: WheelState[], pace: number, submerged: number, snowing: number, rain: number) {
    const drive = Math.min(1, pace / 9)
    let mud = 0
    let sand = 0
    let snow = 0
    let wash = submerged > 0.04 ? 1.4 : 0
    for (const wheel of wheels) {
      if (!wheel.contact) continue
      const stir = drive * (1 + wheel.slip * 1.6)
      mud += (MUD[wheel.surface] ?? 0) * stir
      sand += (SAND[wheel.surface] ?? 0) * stir
      snow += (SNOW[wheel.surface] ?? 0) * stir
      if (wheel.surface === 'water') wash = Math.max(wash, 0.7 * drive)
    }
    snow += snowing * 0.014
    const rinse = Math.exp(-dt * (wash + rain * 0.012))
    const melt = Math.exp(-dt * (snowing > 0.3 ? 0 : 0.05 + drive * 0.04))
    this.mud = Math.min(1, this.mud * rinse + mud * dt)
    this.sand = Math.min(1, this.sand * rinse * Math.exp(-dt * drive * (sand > 0 ? 0 : 0.014)) + sand * dt)
    this.snow = Math.min(1, this.snow * rinse * melt + snow * dt)
    this.damp += ((wash > 0 ? 1 : rain * 0.7) - this.damp) * ease(wash > 0 ? 6 : 0.12, dt)
  }
}
