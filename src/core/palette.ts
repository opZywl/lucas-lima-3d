import { Color } from 'three/webgpu'
import type { BiomeId } from '../types'

export type Paint = [hex: string, detail: number]

export const PAINTS: Record<string, Paint> = {
  granite_black: ['#453d80', 0.12],
  granite_rough: ['#6558a8', 0.12],
  concrete_light: ['#e3d9f2', 0.2],
  concrete_dark: ['#7d72a6', 0.2],
  concrete_panels: ['#b9add6', 0.35],
  concrete_floor: ['#c4b8de', 0.2],
  asphalt: ['#5a5384', 0.12],
  asphalt_snow: ['#b8c9f2', 0.25],
  cobble: ['#b49bc8', 0.6],
  cobble_snow: ['#c3d0f4', 0.5],
  snow_fresh: ['#f4f9ff', 0.15],
  snow_packed: ['#e2edff', 0.2],
  ice: ['#a4e0ff', 0.4],
  log_wall: ['#c2703a', 0.6],
  planks_dark: ['#8c4a38', 0.55],
  planks_weathered: ['#c79a74', 0.5],
  planks_brown: ['#c66f38', 0.55],
  planks_deck: ['#e2a766', 0.55],
  wood_plain: ['#e6a862', 0.35],
  bark: ['#94593e', 0.5],
  bamboo: ['#e2cf62', 0.6],
  thatch: ['#f4c651', 0.5],
  roof_shingles: ['#5f50a6', 0.6],
  roof_planks: ['#b04d38', 0.55],
  roof_clay: ['#f57043', 0.6],
  stone_wall: ['#b3a4c4', 0.6],
  stone_blocks: ['#c1afc8', 0.6],
  brick_red: ['#e05f42', 0.55],
  rock_cliff: ['#9a88b8', 0.45],
  rock_moss: ['#88a84e', 0.45],
  plaster_white: ['#fff4e6', 0.15],
  plaster_warm: ['#ffdca4', 0.15],
  terracotta: ['#f5975a', 0.45],
  mosaic_wave: ['#ffffff', 1],
  sand_dry: ['#ffe3a2', 0.2],
  sand_wet: ['#e0b478', 0.2],
  dirt: ['#d1955e', 0.3],
  mud: ['#94593c', 0.3],
  gravel: ['#c4b39c', 0.35],
  pebbles: ['#cbbab2', 0.5],
  hedge: ['#58b444', 0.55],
  metal_plate: ['#99a2be', 0.35],
  metal_corrugated: ['#aabccc', 0.5],
  metal_shutter: ['#dadeea', 0.5],
  metal_rust: ['#d26c36', 0.4],
  canvas: ['#ffedc8', 0.12],
  knit: ['#ca9470', 0.35],
  cloth_red: ['#f23d36', 0.12],
  cloth_green: ['#34b264', 0.12],
  cloth_blue: ['#3697f0', 0.12],
  cloth_white: ['#fffaf1', 0.12],
  cloth_black: ['#383150', 0.12],
  planks_white: ['#fff6e8', 0.45],
  planks_red: ['#f0463a', 0.45],
  planks_green: ['#38b87a', 0.45],
  planks_blue: ['#44adf4', 0.45],
  planks_yellow: ['#ffcf46', 0.45],
  planks_striped: ['#ffffff', 1],
  metal_black: ['#37335a', 0],
  metal_brushed: ['#dbdef0', 0],
  metal_gold: ['#ffc956', 0],
  matte_white: ['#fdf9ff', 0],
  matte_black: ['#302a4c', 0],
  paint_red: ['#f23b36', 0],
  paint_green: ['#26ad6a', 0],
  paint_blue: ['#3a8bf0', 0],
  paint_yellow: ['#ffc83a', 0],
  paint_white: ['#fff8ee', 0],
  rubber: ['#36314c', 0],
  rope: ['#e6c084', 0],
  window_white: ['#3a2a52', 0]
}

export const OWN: Record<string, Record<string, string>> = {
  lucas: {
    granite_rough: '#f0b494',
    granite_black: '#7f68b4',
    concrete_light: '#fff0dc',
    concrete_dark: '#b07a9c',
    concrete_panels: '#f2c8b0',
    concrete_floor: '#f0bc9c',
    cobble: '#e09a88',
    plaster_white: '#fff0dc',
    planks_dark: '#8e4658',
    planks_brown: '#b0607a',
    planks_weathered: '#a47aa8',
    log_wall: '#a45a62',
    wood_plain: '#d890a0',
    roof_shingles: '#4a3a9c',
    roof_planks: '#6a48b8',
    stone_wall: '#8a7cc0',
    stone_blocks: '#9a8acb',
    bark: '#7a4a78'
  },
  natal: {
    roof_shingles: '#5a6fc8',
    stone_wall: '#a4b2e0',
    stone_blocks: '#b4c0e8'
  },
  praia: {
    concrete_light: '#fff2dc',
    concrete_dark: '#a898c8',
    concrete_floor: '#f6e2c4',
    cobble: '#e8c8a8',
    stone_wall: '#ecd0a8',
    stone_blocks: '#f2d8b0',
    asphalt: '#8a80b0'
  },
  costa: {
    concrete_light: '#fff2dc',
    stone_wall: '#ecd0a8',
    stone_blocks: '#f2d8b0',
    roof_shingles: '#4f7fd8'
  },
  serra: {
    roof_shingles: '#7a4a8c',
    stone_wall: '#c8a898',
    stone_blocks: '#d4b4a0',
    cobble: '#d8ac90'
  }
}

export const GROUND: Record<BiomeId, string[]> = {
  lucas: ['#5cb084', '#6a4fae', '#8674c6', '#e9e0ff', '#dba6d8', '#9a78c4', '#9a6fc0', '#544a86'],
  natal: ['#86b8e4', '#6c98d8', '#7f9ce0', '#f0f7ff', '#d6e6fb', '#a4c0e8', '#b49ac0', '#8090c4'],
  praia: ['#8bcf45', '#5fb441', '#f0a878', '#ffffff', '#ffe49c', '#e6b872', '#eeb06a', '#9a8cac'],
  serra: ['#86c544', '#d08c4c', '#9a9cb4', '#fff6ee', '#f2c886', '#bd9256', '#dc9a58', '#8a7088']
}

export const DETAIL = [0.22, 0.3, 0.4, 0.12, 0.16, 0.14, 0.26, 0.12]

type Leaves = [prefix: string, hexes: string[]][]

export const LEAVES: Record<BiomeId, Leaves> = {
  lucas: [
    ['fir', ['#5a6fd8', '#6a5fd0', '#4f86c8']],
    ['araucaria', ['#5a78cf', '#6c62cc']],
    ['leafy', ['#f06ab4', '#c45cf0', '#ff8ab0', '#9a6cf8']],
    ['ipe', ['#ff9ad0', '#f7b6ff', '#ffc2dc']],
    ['bush_flower', ['#ff8ac8', '#d88aff']],
    ['bush', ['#a860e8', '#e062b8', '#6f72e6']],
    ['fern', ['#58b89a']],
    ['', ['#6cbc92', '#8a86e8']]
  ],
  natal: [
    ['fir', ['#2f9c84', '#2a8a96', '#3aa87a']],
    ['araucaria', ['#2f948c']],
    ['leafy', ['#e06a5a', '#4aa8a0']],
    ['birch', ['#ffc26a']],
    ['bush', ['#3fa88a', '#d8586a']],
    ['', ['#8fc0dc', '#6fb0b8']]
  ],
  praia: [
    ['palm', ['#56b548', '#72c244', '#44a858']],
    ['banana', ['#6cc444', '#92cf4c']],
    ['leafy', ['#58b44e', '#86c44a', '#ffb648', '#ff7f9a']],
    ['ipe', ['#ffd23e', '#ff9ac0']],
    ['agave', ['#4ec4a0', '#6ad0b0']],
    ['fir', ['#4fae5a']],
    ['araucaria', ['#58b254']],
    ['bush_flower', ['#ff7ab0', '#ffb03a']],
    ['bush', ['#66cc48', '#a4d83e', '#ff8fb0']],
    ['beach_grass', ['#dcd866', '#b8d85a']],
    ['', ['#96d84a']]
  ],
  serra: [
    ['fir', ['#4f9a4a', '#6aa83e', '#3f8f60']],
    ['araucaria', ['#4f9e50', '#7aac3c']],
    ['leafy', ['#ff9a34', '#f2603a', '#ffc53c', '#e8486a', '#a8c83e']],
    ['ipe', ['#ffd63a', '#ffbf2e']],
    ['birch', ['#ffd05a']],
    ['bush_flower', ['#ff8a5a', '#ffd24a']],
    ['bush', ['#d8b03a', '#f08a3c', '#9ac044']],
    ['fern', ['#a4c444']],
    ['', ['#c8c84a', '#e0b84a']]
  ]
}

export const WATER: Record<BiomeId, { body: string; deep: string }> = {
  lucas: { body: '#6a6cf0', deep: '#3a2fa8' },
  natal: { body: '#5cb4f0', deep: '#2456b8' },
  praia: { body: '#2fe0d0', deep: '#0f7ad8' },
  serra: { body: '#3fc8c0', deep: '#2a6fb8' }
}

const scratch = new Color()

export const linear = (hex: string): [number, number, number] => {
  scratch.set(hex)
  return [scratch.r, scratch.g, scratch.b]
}

export function leafTone(id: BiomeId, name: string, dice: number, warmth: number) {
  const hexes = LEAVES[id].find(([prefix]) => name.startsWith(prefix))![1]
  const pick = Math.min(hexes.length - 1, Math.floor(dice * hexes.length))
  scratch.set(hexes[pick])
  const rest = dice * hexes.length - pick
  const lift = (rest - 0.5) * 0.12 + (warmth - 1) * 0.3
  const channel = (value: number, share: number) => Math.round(Math.min(1, Math.max(0, value + lift * share)) * 255)
  scratch.convertLinearToSRGB()
  return channel(scratch.r, 1) * 65536 + channel(scratch.g, 0.8) * 256 + channel(scratch.b, 0.4)
}
