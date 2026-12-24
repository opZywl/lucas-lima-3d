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
  shafts: number
}

export const MOODS: Record<BiomeId, Mood> = {
  lucas: { sun: '#c9d2ea', sunPower: 0.34, sky: 1, ambient: 1.5, exposure: 1.18, ground: [0.012, 0.012, 0.013], haze: 0.0022, hazeHeight: 60, hazeTint: [0.9, 0.9, 0.95], glow: 0.1, saturation: 0.72, contrast: 1.08, tint: [1, 1, 1.01], vignette: 0.32, bloom: 0.42, shafts: 0.25 },
  natal: { sun: '#ffa776', sunPower: 0.62, sky: 1, ambient: 1.15, exposure: 1.08, ground: [0.09, 0.11, 0.16], haze: 0.0026, hazeHeight: 90, hazeTint: [1, 1, 1.05], glow: 0.5, saturation: 1.04, contrast: 1.03, tint: [0.99, 1, 1.02], vignette: 0.26, bloom: 0.36, shafts: 0.7 },
  praia: { sun: '#fff1da', sunPower: 4.3, sky: 1, ambient: 1, exposure: 0.92, ground: [0.42, 0.36, 0.26], haze: 0.00055, hazeHeight: 160, hazeTint: [1, 1, 1], glow: 0.3, saturation: 1.08, contrast: 1.04, tint: [1.01, 1, 0.99], vignette: 0.16, bloom: 0.1, shafts: 0.4 },
  serra: { sun: '#ffc48a', sunPower: 3.5, sky: 1, ambient: 1, exposure: 1, ground: [0.14, 0.13, 0.07], haze: 0.0016, hazeHeight: 38, hazeTint: [1.03, 1, 0.95], glow: 0.7, saturation: 1.02, contrast: 1.05, tint: [1.02, 1, 0.97], vignette: 0.22, bloom: 0.18, shafts: 1 }
}
