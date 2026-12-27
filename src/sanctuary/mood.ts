import type { Mood, Tone } from '../sky/moods.ts'
import { tone } from '../sky/moods.ts'
import { mix } from './plan.ts'

const OUTSIDE = {
  sun: tone('#c9d2ea', 1.05), shadeLow: tone('#262a6a', 0.62), shadeHigh: tone('#6d83bd', 0.6), crease: tone('#3a2f86'), rim: tone('#a9c4ea', 0.42), zenith: tone('#1d2740'), middle: tone('#4a5b7a'), skyline: tone('#8295ad'), halo: tone('#9fb0c2'), below: tone('#33465c'),
  cloudTop: tone('#8495ae'), cloudLow: tone('#3d4763'), orb: tone('#dfe6f4', 1.4), lamp: 1, veil: 0.24, haze: 0.0062, hazeHeight: 13, hazeTint: tone('#b9c8dc'), saturation: 0.97, contrast: 1.05, tint: [0.95, 0.99, 1.05] as Tone, vignette: 0.24, bloom: 0.24, glare: 1.2, shafts: 0.12
}
const INSIDE: typeof OUTSIDE = {
  sun: tone('#ffdca8', 2.9), shadeLow: tone('#b8808c', 0.7), shadeHigh: tone('#e6d2e0', 0.74), crease: tone('#a8566e'), rim: tone('#ffd9b0', 0.34), zenith: tone('#6f9fd0'), middle: tone('#a8c8dc'), skyline: tone('#e2e4da'), halo: tone('#ffeecb', 1.05), below: tone('#4a7f86'),
  cloudTop: tone('#f4ead8'), cloudLow: tone('#a9a6bd'), orb: tone('#fff0c0', 4), lamp: 1, veil: 0.05, haze: 0.0016, hazeHeight: 40, hazeTint: tone('#ffe9d2'), saturation: 1.08, contrast: 1.02, tint: [1.02, 1, 0.98] as Tone, vignette: 0.16, bloom: 0.3, glare: 3, shafts: 0.42
}

export class Gloom {
  readonly mood: Partial<Mood>
  weight = 0
  inside = 0

  constructor() {
    this.mood = structuredClone(OUTSIDE)
    this.settle(0)
  }

  settle(inside: number) {
    this.inside = inside
    const mood = this.mood as any
    for (const key of Object.keys(OUTSIDE) as (keyof typeof OUTSIDE)[]) {
      const a = OUTSIDE[key]
      const b = INSIDE[key]
      if (typeof a === 'number') mood[key] = mix(a, b as number, inside)
      else for (let i = 0; i < 3; i++) mood[key][i] = mix(a[i], (b as Tone)[i], inside)
    }
  }
}
