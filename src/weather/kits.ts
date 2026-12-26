import { Color } from 'three/webgpu'
import type { ImpactKind, Surface } from '../types'
import { SHAPE } from './shapes'

export type Tone = [r: number, g: number, b: number]

export const tone = (hex: string): Tone => {
  const { r, g, b } = new Color(hex)
  return [r, g, b]
}

const tones = (...list: string[]) => list.map(tone)

export interface Kit {
  dust: Tone[]
  girth: number
  plume: number
  slip: number
  bits: Tone[]
  shapes: number[]
  grains: number
  wide: number
  weight: number
}

const { dot, flake, crumb, chip, blade, leaf, petal, splat, spark, strip } = SHAPE

export const KITS: Partial<Record<Surface, Kit>> = {
  snow: { dust: tones('#ffffff', '#e4f1ff'), girth: 0.64, plume: 0.95, slip: 1.2, bits: tones('#ffffff', '#cfe8ff'), shapes: [flake, dot, dot], grains: 0.55, wide: 0.075, weight: 0.7 },
  ice: { dust: tones('#f2fbff', '#c9f0ff'), girth: 0.42, plume: 0.12, slip: 0.9, bits: tones('#ffffff', '#8fe2ff'), shapes: [spark, chip], grains: 0.4, wide: 0.07, weight: 0.9 },
  sand: { dust: tones('#ffdd92', '#ffecc0'), girth: 0.62, plume: 0.9, slip: 1.2, bits: tones('#ffcf72', '#fff0c8'), shapes: [dot, crumb], grains: 0.5, wide: 0.06, weight: 1.1 },
  wetsand: { dust: tones('#edc48a'), girth: 0.42, plume: 0.24, slip: 0.7, bits: tones('#d69d5e', '#f0cb94'), shapes: [splat, dot], grains: 0.55, wide: 0.07, weight: 1.2 },
  dirt: { dust: tones('#e8ad74', '#f4c896'), girth: 0.62, plume: 0.85, slip: 1.2, bits: tones('#b9713f', '#e0a066'), shapes: [chip, crumb], grains: 0.45, wide: 0.07, weight: 1.2 },
  mud: { dust: tones('#b87a52'), girth: 0.4, plume: 0.14, slip: 0.7, bits: tones('#8a5136', '#b0714a'), shapes: [splat, splat, dot], grains: 0.8, wide: 0.1, weight: 1.3 },
  grass: { dust: tones('#e2ea9a'), girth: 0.42, plume: 0.12, slip: 0.7, bits: tones('#58c93f', '#9be24a', '#3fae52'), shapes: [blade, blade, leaf, petal], grains: 0.6, wide: 0.1, weight: 0.5 },
  asphalt: { dust: tones('#ffffff', '#ece4ff'), girth: 0.66, plume: 0, slip: 1.5, bits: tones('#ffffff'), shapes: [dot], grains: 0, wide: 0.05, weight: 1 },
  stone: { dust: tones('#f3eafa', '#ddd0ee'), girth: 0.54, plume: 0, slip: 1.3, bits: tones('#cbbadf', '#efe6fa'), shapes: [chip], grains: 0.12, wide: 0.07, weight: 1.1 },
  wood: { dust: tones('#ffe3b4'), girth: 0.44, plume: 0, slip: 1, bits: tones('#e2a058', '#ffcf8c'), shapes: [chip, strip], grains: 0.12, wide: 0.08, weight: 0.8 },
  metal: { dust: tones('#f4f4ff'), girth: 0.44, plume: 0, slip: 1.1, bits: tones('#ffe27a'), shapes: [strip], grains: 0, wide: 0.06, weight: 1 }
}

export interface Hit {
  dust: Tone[]
  bits: Tone[]
  shapes: number[]
  stars: number
  sparks: number
}

export const HITS: Record<ImpactKind, Hit> = {
  metal: { dust: tones('#ffffff'), bits: tones('#c9d0ea'), shapes: [chip], stars: 1, sparks: 1 },
  wood: { dust: tones('#ffe3b4'), bits: tones('#d98d46', '#ffcf8c', '#a9602f'), shapes: [chip, strip], stars: 0.8, sparks: 0 },
  stone: { dust: tones('#f3eafa', '#ddd0ee'), bits: tones('#b9a6d2', '#efe6fa'), shapes: [chip], stars: 0.9, sparks: 0.3 },
  snow: { dust: tones('#ffffff', '#e4f1ff'), bits: tones('#ffffff', '#cfe8ff'), shapes: [flake, dot], stars: 0, sparks: 0 },
  sand: { dust: tones('#ffdd92', '#ffecc0'), bits: tones('#ffcf72', '#fff0c8'), shapes: [dot, crumb], stars: 0, sparks: 0 },
  plastic: { dust: tones('#ffffff'), bits: tones('#ff5d5d', '#ffd23f', '#3fc4ff'), shapes: [chip, dot], stars: 0.9, sparks: 0 },
  ball: { dust: tones('#ffffff'), bits: tones('#ffffff'), shapes: [dot], stars: 0.5, sparks: 0 },
  glass: { dust: tones('#e6fbff'), bits: tones('#a8ecff', '#ffffff'), shapes: [chip, spark], stars: 0.6, sparks: 0 },
  soft: { dust: tones('#fff4dc'), bits: tones('#8fdc55', '#ffd98a'), shapes: [leaf, dot], stars: 0, sparks: 0 }
}

export const STARS = tones('#ffd23f', '#ffffff', '#ff9a3c')
export const SPARKS = tones('#ffe27a', '#ffb13d')
export const WATER = tones('#ffffff', '#a9ecff', '#5fd2fb')
export const FOAM = tones('#ffffff', '#e2f8ff')
export const FUMES = tones('#efe8ff', '#ffffff')
export const FLAMES = tones('#ffd23f', '#ff8a2e', '#ff5a7a')
export const CONFETTI = tones('#ff4d6d', '#ffd23f', '#38c6ff', '#6be04f', '#b06bff', '#ff8a3c', '#ffffff')
