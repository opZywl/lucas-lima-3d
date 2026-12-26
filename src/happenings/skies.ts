import { tone, type Mood } from '../sky/moods'

export const STARLIT: Partial<Mood> = {
  sun: tone('#9fb0ff', 1.7),
  shadeLow: tone('#2a1fa0', 0.5),
  shadeHigh: tone('#6a62f0', 0.55),
  crease: tone('#5a35d0'),
  rim: tone('#8fd8ff', 0.4),
  zenith: tone('#07072e'),
  middle: tone('#1d1766'),
  skyline: tone('#5a37a8'),
  halo: tone('#c86fc0'),
  below: tone('#1c1450'),
  cloudTop: tone('#6d63d8', 0.8),
  cloudLow: tone('#251a72'),
  stars: 2.4,
  aurora: 0,
  haze: 0.0009,
  bloom: 0.34,
  shafts: 0
}

export const GREY: Partial<Mood> = {
  sun: tone('#a7a3e6', 1.35),
  shadeLow: tone('#2f2a86', 0.55),
  shadeHigh: tone('#7a78cc', 0.55),
  crease: tone('#4a3aa8'),
  rim: tone('#bfe0ff', 0.3),
  zenith: tone('#1d1b4a'),
  middle: tone('#3a3878'),
  skyline: tone('#7b78b8'),
  halo: tone('#8f8cc8'),
  below: tone('#2c2a5e'),
  cloudTop: tone('#6f6cb0'),
  cloudLow: tone('#2b295e'),
  orb: tone('#8f8cc8', 0.6),
  stars: 0,
  aurora: 0,
  haze: 0.0032,
  hazeHeight: 90,
  saturation: 1,
  shafts: 0,
  glare: 4
}

export const FLASH: Partial<Mood> = {
  sun: tone('#f2f0ff', 5.5),
  shadeLow: tone('#b8b4ff', 0.9),
  shadeHigh: tone('#e8e6ff', 0.9),
  zenith: tone('#8a86ff', 1.2),
  middle: tone('#c4c0ff', 1.2),
  skyline: tone('#ffffff', 1.1),
  halo: tone('#ffffff', 1.1),
  cloudTop: tone('#ffffff', 1.4),
  cloudLow: tone('#c8c4ff', 1.2)
}

export const WINDY: Partial<Mood> = {
  sun: tone('#ff9a78', 2.1),
  shadeLow: tone('#4a2a9c', 0.56),
  shadeHigh: tone('#9a72e8', 0.52),
  crease: tone('#7a35c0'),
  zenith: tone('#2a2a7a'),
  middle: tone('#8a4aa8'),
  skyline: tone('#ff9a6a'),
  halo: tone('#ffc46a'),
  below: tone('#6a3a78'),
  cloudTop: tone('#ff9a8a'),
  cloudLow: tone('#5a359a'),
  stars: 0,
  haze: 0.0016,
  shafts: 0
}

export const WHITEOUT: Partial<Mood> = {
  sun: tone('#cfe2ff', 1.5),
  shadeLow: tone('#5f86d8', 0.75),
  shadeHigh: tone('#b4d2ff', 0.72),
  crease: tone('#6f8fe0'),
  zenith: tone('#6f97dc'),
  middle: tone('#a8c8f4'),
  skyline: tone('#dcecff'),
  halo: tone('#eef6ff'),
  below: tone('#c4dcf8'),
  cloudTop: tone('#e8f2ff'),
  cloudLow: tone('#8fb0e4'),
  stars: 0,
  aurora: 0,
  haze: 0.013,
  hazeHeight: 160,
  shafts: 0,
  bloom: 0.3
}

const hue = (sky: string, light: string, low: string, warm: string): Partial<Mood> => ({
  sun: tone(light, 2.6),
  shadeLow: tone(low, 0.6),
  shadeHigh: tone(sky, 0.6),
  zenith: tone(low),
  middle: tone(sky),
  skyline: tone(warm),
  halo: tone('#fff1c4'),
  cloudTop: tone(warm),
  cloudLow: tone(sky),
  haze: 0.0009
})

export const DISCO: Partial<Mood>[] = [hue('#ff5fa8', '#ffd0e4', '#7a2ad0', '#ffb14a'), hue('#3ab4ff', '#d0f0ff', '#3a34d8', '#7affd4'), hue('#ff9a3c', '#ffe6b0', '#c03a9a', '#ffe06a'), hue('#46d890', '#e4ffd8', '#1f6ad0', '#d8ff7a')]
