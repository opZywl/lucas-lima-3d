import { Color } from 'three/webgpu'
import type { BiomeId } from '../types'

export type Paint = [hex: string, stroke?: string, span?: number, power?: number]

export const PAINTS: Record<string, Paint> = {
  floor_sun: ['#f59a3e', 'tiles', 9, 0.9],
  floor_ember: ['#e97230', 'tiles', 9, 0.9],
  floor_cream: ['#ffbe74', 'pavers', 5, 0.7],
  floor_walk: ['#f7a860', 'pavers', 4, 0.7],
  floor_road: ['#8a70c8', 'brush', 7],
  floor_lawn: ['#aaa03a', 'meadow', 5],
  granite_black: ['#453d80', 'pavers', 4],
  granite_rough: ['#6558a8', 'pavers', 3],
  concrete_light: ['#e3d9f2', 'brush', 5],
  concrete_dark: ['#7d72a6', 'brush', 5],
  concrete_panels: ['#b9add6', 'pavers', 5],
  concrete_floor: ['#c4b8de', 'pavers', 6],
  asphalt: ['#5a5384', 'brush', 7],
  asphalt_snow: ['#b8c9f2', 'drift', 6],
  cobble: ['#b49bc8', 'cobbles', 3],
  cobble_snow: ['#c3d0f4', 'cobbles', 3],
  snow_fresh: ['#f4f9ff', 'drift', 7],
  snow_packed: ['#e2edff', 'drift', 5],
  ice: ['#7fcdfb', 'frozen', 11, 0.85],
  log_wall: ['#c2703a', 'logs', 2.4],
  planks_dark: ['#8c4a38', 'boards', 2.4],
  planks_weathered: ['#c79a74', 'boards', 2.4],
  planks_brown: ['#c66f38', 'boards', 2.1],
  planks_deck: ['#e2a766', 'deck', 3],
  wood_plain: ['#e6a862', 'grainy', 1.6],
  bark: ['#94593e', 'husk', 2.4],
  bamboo: ['#e2cf62', 'canes', 2],
  thatch: ['#f4c651', 'straw', 2.6],
  roof_shingles: ['#5f50a6', 'shingles', 4],
  roof_planks: ['#b04d38', 'battens', 2.6],
  roof_clay: ['#f57043', 'scales', 3.2],
  stone_wall: ['#b3a4c4', 'rubble', 3.6],
  stone_blocks: ['#c1afc8', 'blocks', 3.2],
  brick_red: ['#e05f42', 'bricks', 3.2],
  rock_cliff: ['#9a88b8', 'cliffs', 8],
  rock_moss: ['#88a84e', 'cliffs', 5],
  plaster_white: ['#fff4e6', 'brush', 4],
  plaster_warm: ['#ffdca4', 'brush', 4],
  terracotta: ['#f5975a', 'tiles', 3.2],
  mosaic_wave: ['#fffaf0', 'surf', 6],
  sand_dry: ['#ffe3a2', 'dunes', 5],
  sand_wet: ['#e0b478', 'dunes', 5],
  dirt: ['#d1955e', 'earth', 4],
  mud: ['#94593c', 'earth', 4],
  gravel: ['#c4b39c', 'shingle', 2.4],
  pebbles: ['#cbbab2', 'shingle', 3],
  hedge: ['#58b444', 'leaves', 1.6],
  metal_plate: ['#99a2be', 'plate', 1.2],
  metal_corrugated: ['#aabccc', 'ribs', 2.7],
  metal_shutter: ['#dadeea', 'slats', 2],
  metal_rust: ['#d26c36', 'brush', 2.5],
  canvas: ['#ffedc8', 'woven', 2],
  knit: ['#ca9470', 'knitted', 1],
  cloth_red: ['#f23d36', 'woven', 2],
  cloth_green: ['#34b264', 'woven', 2],
  cloth_blue: ['#3697f0', 'woven', 2],
  cloth_white: ['#fffaf1', 'woven', 2],
  cloth_black: ['#383150', 'woven', 2],
  planks_white: ['#fff6e8', 'battens', 2.4],
  planks_red: ['#f0463a', 'battens', 2.4],
  planks_green: ['#38b87a', 'battens', 2.4],
  planks_blue: ['#44adf4', 'battens', 2.4],
  planks_yellow: ['#ffcf46', 'battens', 2.4],
  planks_striped: ['#fffaf0', 'stripes', 1.72],
  metal_black: ['#37335a'],
  metal_brushed: ['#dbdef0'],
  metal_gold: ['#ffc956'],
  matte_white: ['#fdf9ff'],
  matte_black: ['#302a4c'],
  paint_red: ['#f23b36'],
  paint_green: ['#26ad6a'],
  paint_blue: ['#3a8bf0'],
  paint_yellow: ['#ffc83a'],
  paint_white: ['#fff8ee'],
  rubber: ['#36314c'],
  rope: ['#e6c084', 'grainy', 0.5],
  window_white: ['#3a2a52']
}

export const LINES: Record<string, { ink?: string; chalk?: string }> = {
  floor_sun: { ink: '#b85030', chalk: '#ffc888' },
  floor_ember: { ink: '#a83e34', chalk: '#ffa658' },
  mosaic_wave: { ink: '#3b2f63' },
  planks_striped: { ink: '#f23b36' },
  brick_red: { chalk: '#ffd9c0' },
  terracotta: { chalk: '#ffe6cc' },
  ice: { ink: '#4496e8', chalk: '#ffffff' },
  snow_fresh: { ink: '#c3d6ff' },
  snow_packed: { ink: '#a9c2f7' },
  asphalt_snow: { ink: '#7f95d6', chalk: '#ffffff' },
  cobble_snow: { ink: '#7c90cf', chalk: '#ffffff' },
  hedge: { ink: '#1f7a4a', chalk: '#b8e65a' },
  thatch: { ink: '#b5742e', chalk: '#ffe9a0' },
  sand_dry: { ink: '#f0bd78', chalk: '#fff6d8' },
  sand_wet: { ink: '#b97e54', chalk: '#f4d3a0' }
}

const MYSTIC = {
  concrete_light: '#f4e8f6',
  concrete_dark: '#8f86c0',
  concrete_floor: '#d8cce4',
  cobble: '#a99cd0',
  plaster_white: '#f6ecf2',
  planks_dark: '#4a4488',
  planks_brown: '#7d5c94',
  planks_weathered: '#8a84b8',
  wood_plain: '#b08ac0',
  roof_shingles: '#1f6f86',
  roof_planks: '#3a4f9a',
  stone_wall: '#d4c8e6',
  stone_blocks: '#e2d6ee',
  bark: '#5a4a80'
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
  },
  mistico: {
    ...MYSTIC,
    plaster_white: '#f3e6f4',
    plaster_warm: '#ffdba8',
    metal_rust: '#f0a0bc',
    asphalt: '#9fdccb',
    concrete_dark: '#8f9be6',
    paint_blue: '#1f7383',
    paint_red: '#8a3f8c',
    paint_green: '#2c8a76',
    rubber: '#3c4da6',
    matte_black: '#1d2c66',
    paint_yellow: '#f2b04c',
    metal_gold: '#e8b04e',
    metal_black: '#2a3578',
    planks_brown: '#6b4a7c',
    planks_weathered: '#a88cc4',
    wood_plain: '#c79ad0',
    cloth_red: '#e0507e',
    cloth_green: '#35b096',
    cloth_blue: '#5468e0',
    cloth_black: '#2a2f70',
    planks_red: '#c9486f',
    planks_green: '#2f9a86',
    planks_blue: '#4f74dc',
    planks_yellow: '#f2b956',
    brick_red: '#b06a9a',
    roof_clay: '#9a4f9e',
    thatch: '#e8bc5a',
    hedge: '#3a9f86'
  },
  vesper: {
    ...MYSTIC,
    plaster_white: '#efe4fb',
    plaster_warm: '#f6dcea',
    stone_blocks: '#dccff0',
    stone_wall: '#b3a4dc',
    concrete_light: '#fbf2ff',
    concrete_dark: '#8673c4',
    concrete_floor: '#cdbfe6',
    cobble: '#a896d6',
    granite_rough: '#c4b4e4',
    granite_black: '#5b4c9c',
    rock_cliff: '#8577bc',
    rock_moss: '#3f9c8e',
    roof_shingles: '#1d7280',
    roof_clay: '#2f97a0',
    roof_planks: '#34459c',
    planks_dark: '#6b4a7c',
    planks_brown: '#8d5f9c',
    planks_weathered: '#a98bc4',
    planks_deck: '#b893cc',
    wood_plain: '#c79ad0',
    bark: '#5f4a88',
    hedge: '#2f9a86',
    metal_gold: '#ffcf62',
    terracotta: '#c9b6e8',
    cloth_green: '#1f8290',
    cloth_white: '#fff0d8',
    cloth_red: '#c4548e',
    cloth_blue: '#5a62d0'
  },
  trilhos: {
    ...MYSTIC,
    rock_moss: '#2f8f86',
    metal_black: '#2a3578',
    metal_gold: '#e8b04e',
    planks_dark: '#5c4a86',
    planks_weathered: '#8f7ab0',
    gravel: '#a79bd0',
    bark: '#6b4a7c',
    plaster_warm: '#ff9fbe',
    metal_rust: '#d98557',
    paint_green: '#4fa878',
    paint_blue: '#7f96ea'
  },
  arcano: {
    ...MYSTIC,
    stone_blocks: '#8d6cf0',
    stone_wall: '#b7a6e4',
    brick_red: '#a63a66',
    roof_clay: '#ff6d3e',
    ice: '#86dcff',
    snow_fresh: '#f0faff',
    snow_packed: '#c9ecff',
    concrete_light: '#e2f0ff',
    concrete_dark: '#5a4fb0',
    concrete_panels: '#7a3560',
    concrete_floor: '#c9bdec',
    plaster_white: '#ffe4da',
    plaster_warm: '#ffcfb4',
    roof_shingles: '#ffa582',
    roof_planks: '#ffb08a',
    terracotta: '#ffd98a',
    thatch: '#ffdf7a',
    bark: '#6d56a0',
    rock_moss: '#2f9a86',
    hedge: '#3cb894',
    rock_cliff: '#8577be',
    granite_rough: '#6b5cc8',
    granite_black: '#2f3078',
    planks_dark: '#5b4794',
    planks_brown: '#94609c',
    planks_weathered: '#a096cc',
    planks_deck: '#d69a7a',
    wood_plain: '#c79ccf',
    log_wall: '#7d5590',
    metal_rust: '#f0884a',
    metal_gold: '#ffca5e',
    metal_black: '#3b3a7a',
    metal_corrugated: '#9fc4f0',
    cobble: '#a89ad4',
    gravel: '#b9aee0',
    dirt: '#9a7fb8',
    mud: '#5c3f7e',
    rope: '#e8c48e',
    cloth_red: '#ff5f7a',
    cloth_green: '#4fd0a8',
    cloth_blue: '#6f8cff',
    cloth_white: '#fff3e6',
    cloth_black: '#343a86',
    paint_red: '#ff5a5f',
    paint_blue: '#4f7dff',
    paint_green: '#2fb58f',
    paint_yellow: '#ffd35c',
    paint_white: '#fff6ee',
    matte_white: '#fffaf6',
    matte_black: '#2f2d66',
    rubber: '#37346a'
  }
}

export const GROUND: Record<BiomeId, string[]> = {
  lucas: ['#aca83e', '#a0743e', '#8d7ccb', '#efe6ff', '#ffc98e', '#cf8f7c', '#efa256', '#6a589a'],
  natal: ['#86b8e4', '#6c98d8', '#7f9ce0', '#f0f7ff', '#d6e6fb', '#a4c0e8', '#b49ac0', '#8090c4'],
  praia: ['#8bcf45', '#5fb441', '#f0a878', '#ffffff', '#ffe49c', '#e6b872', '#eeb06a', '#9a8cac'],
  serra: ['#86c544', '#d08c4c', '#b09ccc', '#fff6ee', '#f2c886', '#bd9256', '#dc9a58', '#8a7088'],
  mistico: ['#4aa88c', '#8f74b4', '#9d98cc', '#f0ecff', '#e6d2c8', '#a894b4', '#a486c0', '#8c86bc']
}

export const SOIL: [stroke: string, span: number, power: number][] = [
  ['meadow', 7, 0.42],
  ['earth', 6, 0.5],
  ['cliffs', 13, 0.6],
  ['drift', 9, 0.4],
  ['dunes', 8, 0.45],
  ['dunes', 7, 0.5],
  ['earth', 6, 0.5],
  ['shingle', 3.6, 0.5]
]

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
    ['palm', ['#86bd52', '#a2c95a', '#6cb062']],
    ['banana', ['#94c856', '#b0d264']],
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
  ],
  mistico: [
    ['fir', ['#2a8690', '#2f9a8c', '#3a72a8']],
    ['araucaria', ['#2f8c94', '#3a74aa']],
    ['leafy', ['#c25ac0', '#8a56dc', '#e26aa8', '#5f6ae0']],
    ['ipe', ['#d8a0ff', '#ffb4e4', '#b0b4ff']],
    ['birch', ['#ffcf62', '#ffbe4a']],
    ['bush_flower', ['#ffc46a', '#e08aff']],
    ['bush', ['#4f8cc8', '#7a66d8', '#3aa39a']],
    ['fern', ['#46bca4']],
    ['', ['#58b89c', '#7c8ee0']]
  ]
}

export const PLANT: [hex: string, share: number][] = [
  ['#ffffff', 1],
  ['#3c2478', 0.56],
  ['#fff2fa', 0.4],
  ['#8a565e', 0],
  ['#f4e9f0', 0],
  ['#c9a07a', 0],
  ['#74b04a', 0],
  ['#7d4a3a', 0],
  ['#fff8ff', 0],
  ['#ffd23c', 0],
  ['#ff8fc4', 0],
  ['#ffb52e', 0],
  ['#8a4a30', 0],
  ['#a5604e', 0],
  ['#b8d45c', 0],
  ['#e0b060', 0]
]

export const WATER: Record<BiomeId, { body: string; deep: string }> = {
  lucas: { body: '#6a6cf0', deep: '#3a2fa8' },
  natal: { body: '#5cb4f0', deep: '#2456b8' },
  praia: { body: '#2fe0d0', deep: '#0f7ad8' },
  serra: { body: '#3fc8c0', deep: '#2a6fb8' },
  mistico: { body: '#3f9fd0', deep: '#1c2f8c' }
}

const scratch = new Color()
const hsl = { h: 0, s: 0, l: 0 }

export const inkOf = (tint: Color) => {
  tint.getHSL(hsl)
  const cold = hsl.h > 0.12 && hsl.h < 0.72
  const turn = hsl.h + (cold ? (0.7 - hsl.h) * 0.16 : ((hsl.h < 0.2 ? hsl.h + 1 : hsl.h) - 0.94) * -0.4)
  return new Color().setHSL((turn + 1) % 1, Math.min(1, hsl.s * 0.92 + 0.08), hsl.l * 0.5)
}

export const chalkOf = (tint: Color) => {
  tint.getHSL(hsl)
  return new Color().setHSL(hsl.h, hsl.s, hsl.l + (1 - hsl.l) * 0.42).lerp(new Color('#fff1d6'), 0.12)
}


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
