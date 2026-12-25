import type { BiomeId } from '../types'

export interface Mood {
  sun: string
  sunPower: number
  sky: number
  ambient: number
  exposure: number
  ground: [number, number, number]
  haze: number
  hazeHeight: number
  hazeTint: [number, number, number]
  glow: number
  saturation: number
  contrast: number
  tint: [number, number, number]
  vignette: number
  bloom: number
  glare: number
  shafts: number
}

export const MOODS: Record<BiomeId, Mood> = {
  lucas: { sun: '#c9d2ea', sunPower: 1.7, sky: 1, ambient: 2.9, exposure: 1.6, ground: [0.012, 0.012, 0.013], haze: 0.0019, hazeHeight: 44, hazeTint: [0.8, 0.82, 0.88], glow: 0.1, saturation: 0.62, contrast: 1.12, tint: [1, 1, 1.01], vignette: 0.32, bloom: 0.3, glare: 3, shafts: 0.25 },
  natal: { sun: '#ffb287', sunPower: 1, sky: 1, ambient: 1.4, exposure: 1.32, ground: [0.09, 0.11, 0.16], haze: 0.0013, hazeHeight: 80, hazeTint: [0.8, 0.94, 1.16], glow: 0.6, saturation: 1.05, contrast: 1.12, tint: [0.95, 1.01, 1.05], vignette: 0.26, bloom: 0.3, glare: 4, shafts: 0.5 },
  praia: { sun: '#fff1da', sunPower: 4.4, sky: 1, ambient: 1.05, exposure: 0.86, ground: [0.42, 0.36, 0.26], haze: 0.00042, hazeHeight: 160, hazeTint: [0.92, 0.98, 1.06], glow: 0.3, saturation: 1.18, contrast: 1.13, tint: [1.01, 1, 0.99], vignette: 0.16, bloom: 0.1, glare: 9, shafts: 0.4 },
  serra: { sun: '#ffc48c', sunPower: 4.4, sky: 1, ambient: 1.1, exposure: 0.84, ground: [0.11, 0.13, 0.06], haze: 0.0011, hazeHeight: 34, hazeTint: [0.78, 0.88, 1], glow: 0.32, saturation: 1.14, contrast: 1.13, tint: [1, 1.01, 0.99], vignette: 0.22, bloom: 0.16, glare: 8, shafts: 0.55 }
}
