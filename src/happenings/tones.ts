import { Color } from 'three/webgpu'

export type Tone = readonly [number, number, number]

const pot = new Color()

export const tone = (hex: string, gain = 1): Tone => {
  pot.set(hex)
  return [pot.r * gain, pot.g * gain, pot.b * gain]
}

export const tones = (...list: string[]) => list.map((hex) => tone(hex))

export const PARTY = tones('#ff4f6d', '#ffc93c', '#3ddc97', '#3aa8ff', '#b26bff', '#ff8a3d')
export const PAPER = tones('#ff5c7a', '#ffd24a', '#4fe0a4', '#54b4ff', '#c58bff', '#fff8ee')
export const GOLD = tones('#ffd447', '#ffb21f', '#fff1a8')
export const DUST = tones('#fff8ee', '#e8dcff', '#d9cdf4')
export const SNOW = tones('#ffffff', '#dff0ff', '#c4e0ff')
export const SAND = tones('#ffe3a2', '#ffd27a', '#fff0c8')
export const SMOKE = tones('#8d7fc4', '#a89be0', '#6f61a8')
export const FIRE = tones('#ffd447', '#ff8a2a', '#ff4d3a')
export const WHITE: Tone = [1, 0.97, 0.9]
export const INK = tone('#302a4c')
