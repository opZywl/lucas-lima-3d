import { Color } from 'three/webgpu'
import { TONES } from './heap.ts'

export type Tone = string | readonly [hex: string, glow: number]
export type Coat = readonly Tone[]

const SHIP: Coat = ['#2f2a47', '#4d3b5c', '#74789c', '#94624a', '#c04a30', '#73509c', '#f3ead8', ['#ffb84a', 2.6], '#c9a36b', '#d9a56c', '#5d6184', '#16142a']

const PEAK: Coat = ['#5c69a4', '#414c86', '#eaf1ff', ['#9fe2ff', 0.2], '#7d5140', '#a06d4a', '#c9a36b', '#6d7299', '#eadfc4', ['#ffb84a', 2.6], '#b8482f', '#16142a']

const MAN: Coat = ['#3f4468', '#b8482f', '#e2a682', '#7a4a2c', '#c04a30', '#dd6a55', '#3a2d40', '#8b90b6', '#15121f', '#fbf3e2', '#b58252', ['#ffc45c', 2.4]]

export const COATS: Record<string, Coat> = {
  patrol0: SHIP,
  patrol1: SHIP.map((tone, i) => (i === 4 ? '#a83a2c' : i === 5 ? '#4f4f9e' : i === 3 ? '#8a5a52' : tone)),
  patrol2: SHIP.map((tone, i) => (i === 4 ? '#7a4a92' : i === 5 ? '#c04a30' : i === 1 ? '#54424f' : tone)),
  chaser0: SHIP,
  chaser1: SHIP.map((tone, i) => (i === 4 ? '#7a4a92' : i === 5 ? '#b8482f' : tone)),
  barge: SHIP.map((tone, i) => (i === 3 ? '#8c6250' : tone)),
  web: SHIP.map((tone, i) => (i === 6 ? ['#efe2c0', 0.3] : i === 8 ? ['#d9b276', 0.24] : i === 2 ? '#9a9ec4' : tone)),
  fire: SHIP.map((tone, i) => (i === 4 ? ['#ff4300', 0.9] : i === 9 ? ['#ff9410', 1.5] : i === 7 ? ['#ffe07a', 2.4] : tone)),
  peak0: PEAK,
  peak1: PEAK.map((tone, i) => (i === 0 ? '#6a6fa6' : i === 1 ? '#4a4b84' : i === 10 ? '#5f58a8' : tone)),
  peak2: PEAK.map((tone, i) => (i === 0 ? '#7b98e6' : i === 1 ? '#5f7bd6' : tone)),
  peak3: PEAK.map((tone, i) => (i === 10 ? '#2c7d72' : i === 4 ? '#6b4a44' : tone)),
  man0: MAN,
  man1: MAN.map((tone, i) => (i === 0 ? '#5a4a86' : i === 1 ? '#c9a36b' : i === 3 ? '#d8d2c8' : i === 4 ? '#d2a03a' : i === 7 ? '#a07a52' : tone)),
  man2: MAN.map((tone, i) => (i === 0 ? '#4a6a6e' : i === 1 ? '#e6d3a8' : i === 3 ? '#b5562c' : i === 4 ? '#8a4a9a' : i === 2 ? '#b97a58' : tone)),
  man3: MAN.map((tone, i) => (i === 0 ? '#8a4238' : i === 1 ? '#3d3355' : i === 3 ? '#3a2c30' : i === 4 ? '#e8d9b4' : i === 2 ? '#8c5a42' : i === 7 ? '#7f86ab' : tone)),
  man4: MAN.map((tone, i) => (i === 0 ? '#6b5b3e' : i === 1 ? '#8b3a2c' : i === 3 ? '#8d8a96' : i === 4 ? '#4f7f9a' : tone))
}

export function dye(coat: Coat, out: Float32Array, at: number) {
  const color = new Color()
  for (let i = 0; i < TONES; i++) {
    const tone = coat[i] ?? '#ff00ff'
    color.set(typeof tone === 'string' ? tone : tone[0])
    out[at + i * 4] = color.r
    out[at + i * 4 + 1] = color.g
    out[at + i * 4 + 2] = color.b
    out[at + i * 4 + 3] = typeof tone === 'string' ? 0 : tone[1]
  }
}
