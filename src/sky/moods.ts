import { Color } from 'three/webgpu'
import type { BiomeId } from '../types'

export type Tone = [number, number, number]

export interface Mood {
  sun: Tone
  shadeLow: Tone
  shadeHigh: Tone
  crease: Tone
  rim: Tone
  zenith: Tone
  middle: Tone
  skyline: Tone
  halo: Tone
  below: Tone
  spread: number
  cloudTop: Tone
  cloudLow: Tone
  orb: Tone
  vivid: number
  lift: number
  lamp: number
  veil: number
  orbSize: number
  moon: number
  stars: number
  aurora: number
  gloss: number
  exposure: number
  haze: number
  hazeHeight: number
  hazeTint: Tone
  glow: number
  saturation: number
  contrast: number
  tint: Tone
  vignette: number
  bloom: number
  glare: number
  shafts: number
}

const shade = new Color()

export const tone = (hex: string, gain = 1): Tone => {
  shade.set(hex)
  return [shade.r * gain, shade.g * gain, shade.b * gain]
}

export const MOODS: Record<BiomeId, Mood> = {
  lucas: {
    sun: tone('#ffe6cf', 2.5),
    shadeLow: tone('#4a2fc4', 0.62),
    shadeHigh: tone('#8f7bff', 0.62),
    crease: tone('#6a35d8'),
    rim: tone('#ff9ed8', 0.4),
    zenith: tone('#1b1259', 1),
    middle: tone('#5b35b0', 1),
    skyline: tone('#ff8f98', 1),
    halo: tone('#ffb45e', 1.1),
    below: tone('#3a2468', 1),
    spread: 3,
    cloudTop: tone('#ffb6cf', 1),
    cloudLow: tone('#6a46c4', 1),
    orb: tone('#fff0dc', 2.2),
    vivid: 1.22,
    lift: 0.8,
    lamp: 0.25,
    veil: 0.4,
    orbSize: 3.4,
    moon: 1,
    stars: 1,
    aurora: 0,
    gloss: 1,
    exposure: 1,
    haze: 0.0008,
    hazeHeight: 60,
    hazeTint: tone('#ffffff'),
    glow: 0.25,
    saturation: 1.06,
    contrast: 1.04,
    tint: [1, 1, 1],
    vignette: 0.2,
    bloom: 0.16,
    glare: 4,
    shafts: 0.2
  },
  natal: {
    sun: tone('#a9cbff', 2.3),
    shadeLow: tone('#2743c0', 0.6),
    shadeHigh: tone('#6f9bff', 0.62),
    crease: tone('#3f4fd0'),
    rim: tone('#a6ffe6', 0.35),
    zenith: tone('#0b1550', 1),
    middle: tone('#1f4aa6', 1),
    skyline: tone('#6cc4e6', 0.9),
    halo: tone('#bdf0ff', 1),
    below: tone('#5f86c8', 1),
    spread: 3,
    cloudTop: tone('#bfe0ff', 0.9),
    cloudLow: tone('#3f62c0', 1),
    orb: tone('#f4fbff', 2.4),
    vivid: 1.2,
    lift: 0.82,
    lamp: 0.85,
    veil: 0.25,
    orbSize: 2.6,
    moon: 1,
    stars: 1,
    aurora: 1,
    gloss: 1,
    exposure: 1,
    haze: 0.0006,
    hazeHeight: 70,
    hazeTint: tone('#ffffff'),
    glow: 0.3,
    saturation: 1.06,
    contrast: 1.04,
    tint: [1, 1, 1],
    vignette: 0.18,
    bloom: 0.24,
    glare: 4,
    shafts: 0.2
  },
  praia: {
    sun: tone('#fff0cc', 3.3),
    shadeLow: tone('#5a7be0', 0.5),
    shadeHigh: tone('#8fc4ff', 0.6),
    crease: tone('#6f62e0'),
    rim: tone('#fff6d8', 0.25),
    zenith: tone('#1666e0', 1),
    middle: tone('#46b4fa', 1),
    skyline: tone('#c4f0ff', 1),
    halo: tone('#fff2c0', 1.1),
    below: tone('#e8d8a8', 0.8),
    spread: 3,
    cloudTop: tone('#ffffff', 1.12),
    cloudLow: tone('#9fc6f4', 1),
    orb: tone('#fff6cf', 6),
    vivid: 1.26,
    lift: 0.84,
    lamp: 0.4,
    veil: 0.2,
    orbSize: 2.6,
    moon: 0,
    stars: 0,
    aurora: 0,
    gloss: 1,
    exposure: 1,
    haze: 0.00046,
    hazeHeight: 160,
    hazeTint: tone('#ffffff'),
    glow: 0.25,
    saturation: 1.05,
    contrast: 1.03,
    tint: [1, 1, 1],
    vignette: 0.1,
    bloom: 0.12,
    glare: 6,
    shafts: 0.3
  },
  serra: {
    sun: tone('#ffc46b', 3.2),
    shadeLow: tone('#6a3aa8', 0.56),
    shadeHigh: tone('#a98bff', 0.5),
    crease: tone('#8a3ac0'),
    rim: tone('#ffd68a', 0.4),
    zenith: tone('#3f63cf', 1),
    middle: tone('#f7a877', 1),
    skyline: tone('#ffdc98', 1.02),
    halo: tone('#fff09f', 1.15),
    below: tone('#a87848', 0.8),
    spread: 3,
    cloudTop: tone('#ffe6b0', 1.08),
    cloudLow: tone('#d07fa8', 1),
    orb: tone('#fff0b0', 6),
    vivid: 1.24,
    lift: 0.82,
    lamp: 0.5,
    veil: 0.08,
    orbSize: 3.2,
    moon: 0,
    stars: 0,
    aurora: 0,
    gloss: 1,
    exposure: 1,
    haze: 0.00062,
    hazeHeight: 60,
    hazeTint: tone('#ffffff'),
    glow: 0.35,
    saturation: 1.05,
    contrast: 1.03,
    tint: [1, 1, 1],
    vignette: 0.14,
    bloom: 0.16,
    glare: 6,
    shafts: 0.45
  },
  mistico: {
    sun: tone('#ffe2ae', 2.5),
    shadeLow: tone('#1f3fb0', 0.6),
    shadeHigh: tone('#5f9ce0', 0.62),
    crease: tone('#3a3ac0'),
    rim: tone('#ffd590', 0.42),
    zenith: tone('#0a1650', 1),
    middle: tone('#17568a', 1),
    skyline: tone('#3fa9b4', 0.66),
    halo: tone('#ffe6bc', 0.94),
    below: tone('#1f5f78', 1),
    spread: 22,
    cloudTop: tone('#d8f0dc', 0.96),
    cloudLow: tone('#2f4fa6', 0.86),
    orb: tone('#ffe7b0', 0.77),
    vivid: 1.22,
    lift: 0.82,
    lamp: 0.95,
    veil: 0.32,
    orbSize: 5.2,
    moon: 2,
    stars: 1,
    aurora: 0,
    gloss: 1,
    exposure: 1,
    haze: 0.0011,
    hazeHeight: 34,
    hazeTint: tone('#ffffff'),
    glow: 0.27,
    saturation: 1.06,
    contrast: 1.04,
    tint: [1, 1, 1],
    vignette: 0.2,
    bloom: 0.24,
    glare: 2.6,
    shafts: 0.26
  }
}

export const GLOOM: Partial<Mood> = {
  sun: tone('#a8c4ff', 1.35),
  shadeLow: tone('#14246e', 0.5),
  shadeHigh: tone('#33589c', 0.46),
  crease: tone('#1f1f78'),
  rim: tone('#7dffd8', 0.34),
  zenith: tone('#060d30', 1),
  middle: tone('#0c2f56', 1),
  skyline: tone('#1b6470', 0.52),
  halo: tone('#c8f0e0', 0.62),
  below: tone('#0e3344', 1),
  cloudTop: tone('#7fb0b8', 0.7),
  cloudLow: tone('#182c66', 0.8),
  vivid: 1.12,
  lift: 0.66,
  lamp: 1.05,
  stars: 0.6,
  haze: 0.0075,
  hazeHeight: 30,
  glow: 0.2,
  contrast: 1.08,
  vignette: 0.36
}
