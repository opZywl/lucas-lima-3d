import type { BiomeId } from '../../types.ts'
import { blendShape, SHAPES, type Shape, type ShapeId } from '../body/shape.ts'
import { DYE, HAIR, SKIN, tone, type Dye, type HairTone } from './tone.ts'

export type Age = 'tot' | 'child' | 'teen' | 'adult' | 'elder'
export type Pattern = 'plain' | 'stripes' | 'band' | 'checks' | 'dots' | 'suit' | 'bib' | 'zigzag' | 'raglan' | 'badge' | 'zip' | 'floral' | 'stars'
export const PATTERNS: Pattern[] = ['plain', 'stripes', 'band', 'checks', 'dots', 'suit', 'bib', 'zigzag', 'raglan', 'badge', 'zip', 'floral', 'stars']

export const ZONES = 16
const ZONE = { skin: 0, hair: 1, top: 2, trim: 3, bottom: 4, shoe: 5, extra: 6, edge: 7, leg: 8, hand: 9, item: 10, sole: 11, white: 12, ink: 13, metal: 14, plain: 15 } as const

export interface Look {
  shape: Shape
  build: ShapeId
  age: Age
  parts: string[]
  tones: Float32Array
  pattern: number
  hat: boolean
  heel: number
  tuft: number
  skates: boolean
  float: boolean
}

export interface Order {
  biome: BiomeId
  pose?: string
  child?: boolean
  age?: Age
  floor?: boolean
}

type Luck = () => number
const pick = <T>(luck: Luck, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(luck() * list.length))]

interface Suit {
  top: string
  arms: 'bare' | 'short' | 'long' | 'puff' | 'bell'
  legs: 'trousers' | 'shorts' | 'skirt' | 'dress' | 'none'
  feet: 'sneaker' | 'boot' | 'sandal' | 'barefoot' | 'skate'
  colors: [Dye, Dye, Dye][]
  shoes: Dye[]
  patterns: Pattern[]
  gear?: string[][]
  tights?: boolean
}

const SUITS: Record<BiomeId, Suit[]> = {
  lucas: [
    { top: 'buttoned', arms: 'long', legs: 'trousers', feet: 'sneaker', colors: [['navy', 'cream', 'slate'], ['teal', 'cream', 'ink'], ['plum', 'cream', 'navy'], ['cocoa', 'cream', 'navy']], shoes: ['cocoa', 'ink'], patterns: ['suit'] },
    { top: 'coat', arms: 'long', legs: 'trousers', feet: 'boot', colors: [['amber', 'cocoa', 'navy'], ['red', 'ink', 'ink'], ['stone', 'ink', 'slate'], ['pine', 'cream', 'cocoa']], shoes: ['cocoa', 'ink'], patterns: ['zip'], gear: [[], ['scarf'], ['satchel']] },
    { top: 'shirt', arms: 'long', legs: 'trousers', feet: 'sneaker', colors: [['lemon', 'orange', 'navy'], ['coral', 'cream', 'denim'], ['mint', 'white', 'violet'], ['white', 'red', 'denim'], ['pink', 'lemon', 'ink']], shoes: ['white', 'red', 'lemon'], patterns: ['raglan', 'stripes', 'badge', 'band', 'plain'], gear: [[], [], ['satchel'], ['backpack']] },
    { top: 'shirt+hood', arms: 'long', legs: 'trousers', feet: 'sneaker', colors: [['violet', 'lemon', 'ink'], ['lime', 'white', 'navy'], ['orange', 'cream', 'slate'], ['sky', 'pink', 'ink']], shoes: ['white', 'pink', 'lime'], patterns: ['badge', 'band', 'plain'] },
    { top: 'dress', arms: 'long', legs: 'dress', feet: 'boot', colors: [['red', 'cream', 'ink'], ['teal', 'lemon', 'ink'], ['violet', 'rose', 'navy']], shoes: ['cocoa', 'ink'], patterns: ['dots', 'plain'], tights: true, gear: [[], ['satchel'], ['scarf']] },
    { top: 'turtleneck', arms: 'long', legs: 'skirt', feet: 'boot', colors: [['cream', 'red', 'plum'], ['rose', 'cream', 'teal'], ['amber', 'cream', 'navy']], shoes: ['cocoa', 'ink'], patterns: ['plain', 'stripes'], tights: true }
  ],
  natal: [
    { top: 'puffer', arms: 'puff', legs: 'trousers', feet: 'boot', colors: [['red', 'cream', 'navy'], ['amber', 'red', 'cocoa'], ['teal', 'lemon', 'ink'], ['sky', 'white', 'navy'], ['pink', 'cream', 'violet'], ['lime', 'white', 'slate']], shoes: ['cocoa', 'red', 'lemon'], patterns: ['zip', 'plain'], gear: [['scarf'], []] },
    { top: 'coat', arms: 'long', legs: 'trousers', feet: 'boot', colors: [['red', 'white', 'ink'], ['pine', 'cream', 'cocoa'], ['blue', 'cream', 'ink'], ['tan', 'cream', 'cocoa']], shoes: ['cocoa', 'ink'], patterns: ['zip'], gear: [['scarf']] },
    { top: 'turtleneck', arms: 'long', legs: 'trousers', feet: 'boot', colors: [['red', 'white', 'denim'], ['green', 'cream', 'cocoa'], ['cream', 'red', 'navy'], ['blue', 'white', 'slate']], shoes: ['cocoa', 'tan'], patterns: ['zigzag', 'stripes', 'band'], gear: [['scarf'], []] },
    { top: 'coat', arms: 'long', legs: 'none', feet: 'boot', colors: [['plum', 'cream', 'ink'], ['coral', 'white', 'navy'], ['mint', 'white', 'violet']], shoes: ['cocoa', 'white'], patterns: ['zip'], tights: true, gear: [['scarf']] }
  ],
  praia: [
    { top: 'bare', arms: 'bare', legs: 'shorts', feet: 'barefoot', colors: [['coral', 'white', 'coral'], ['teal', 'white', 'teal'], ['lemon', 'white', 'lemon'], ['blue', 'white', 'blue'], ['pink', 'white', 'pink']], shoes: ['tan'], patterns: ['plain'] },
    { top: 'swimsuit', arms: 'bare', legs: 'none', feet: 'barefoot', colors: [['red', 'white', 'red'], ['violet', 'lemon', 'violet'], ['teal', 'cream', 'teal'], ['lemon', 'coral', 'lemon'], ['pink', 'white', 'pink']], shoes: ['tan'], patterns: ['plain', 'stripes', 'dots'] },
    { top: 'buttoned', arms: 'short', legs: 'shorts', feet: 'sandal', colors: [['coral', 'lemon', 'white'], ['sky', 'white', 'khaki'], ['mint', 'pink', 'navy'], ['orange', 'cream', 'teal'], ['lemon', 'green', 'denim']], shoes: ['cocoa', 'teal', 'red'], patterns: ['floral', 'floral', 'stripes'] },
    { top: 'shirt', arms: 'short', legs: 'shorts', feet: 'sandal', colors: [['white', 'blue', 'coral'], ['lemon', 'white', 'blue'], ['pink', 'white', 'violet'], ['sky', 'lemon', 'red']], shoes: ['blue', 'pink', 'lemon'], patterns: ['stripes', 'band', 'badge', 'raglan'] },
    { top: 'dress', arms: 'bare', legs: 'dress', feet: 'sandal', colors: [['white', 'sky', 'white'], ['coral', 'lemon', 'coral'], ['lemon', 'white', 'lemon'], ['teal', 'white', 'teal']], shoes: ['cocoa', 'coral'], patterns: ['floral', 'dots', 'stripes'] }
  ],
  serra: [
    { top: 'buttoned', arms: 'long', legs: 'trousers', feet: 'boot', colors: [['red', 'ink', 'denim'], ['green', 'lemon', 'khaki'], ['orange', 'navy', 'slate'], ['sky', 'navy', 'cocoa']], shoes: ['cocoa', 'tan'], patterns: ['checks'], gear: [['backpack'], []] },
    { top: 'shirt', arms: 'short', legs: 'shorts', feet: 'boot', colors: [['lime', 'white', 'khaki'], ['coral', 'cream', 'denim'], ['lemon', 'pine', 'khaki'], ['teal', 'white', 'navy']], shoes: ['cocoa', 'red'], patterns: ['badge', 'band', 'raglan', 'stripes'], gear: [['backpack'], ['backpack'], ['satchel']] },
    { top: 'puffer', arms: 'long', legs: 'trousers', feet: 'boot', colors: [['orange', 'cream', 'slate'], ['blue', 'white', 'khaki'], ['pine', 'amber', 'cocoa'], ['violet', 'cream', 'ink']], shoes: ['cocoa', 'orange'], patterns: ['zip', 'raglan'], gear: [['backpack'], []] },
    { top: 'shirt', arms: 'long', legs: 'trousers', feet: 'boot', colors: [['cream', 'denim', 'denim'], ['red', 'denim', 'denim'], ['lemon', 'cocoa', 'cocoa']], shoes: ['cocoa', 'red'], patterns: ['bib'] }
  ],
  mistico: [
    { top: 'robe', arms: 'bell', legs: 'dress', feet: 'boot', colors: [['midnight', 'amber', 'ink'], ['plum', 'lemon', 'ink'], ['teal', 'cream', 'navy'], ['violet', 'amber', 'ink'], ['navy', 'mint', 'ink'], ['amber', 'plum', 'navy']], shoes: ['cocoa', 'ink'], patterns: ['stars', 'stars', 'plain', 'suit', 'band'], tights: true, gear: [['cloak'], ['cloak'], ['scarf'], [], ['satchel']] },
    { top: 'robe', arms: 'bell', legs: 'dress', feet: 'boot', colors: [['violet', 'cream', 'navy'], ['midnight', 'rose', 'ink'], ['cream', 'plum', 'navy'], ['plum', 'amber', 'ink'], ['teal', 'lemon', 'ink']], shoes: ['cocoa', 'ink'], patterns: ['stars', 'plain', 'dots', 'zigzag'], tights: true, gear: [['cloak'], ['scarf'], ['cloak'], []] },
    { top: 'coat', arms: 'long', legs: 'dress', feet: 'boot', colors: [['midnight', 'amber', 'ink'], ['plum', 'lemon', 'ink'], ['teal', 'cream', 'navy'], ['violet', 'amber', 'ink']], shoes: ['cocoa', 'ink'], patterns: ['zip'], tights: true, gear: [['scarf'], ['scarf'], ['satchel', 'scarf']] },
    { top: 'turtleneck', arms: 'long', legs: 'trousers', feet: 'boot', colors: [['amber', 'plum', 'navy'], ['cream', 'teal', 'plum'], ['violet', 'lemon', 'ink'], ['teal', 'cream', 'cocoa'], ['cream', 'midnight', 'violet'], ['amber', 'cream', 'midnight']], shoes: ['cocoa', 'ink'], patterns: ['stripes', 'zigzag', 'plain', 'stars'], gear: [['cloak'], ['cloak'], ['scarf'], ['scarf', 'satchel']] }
  ]
}

const HATS: Record<BiomeId, (string | null)[]> = {
  lucas: [null, null, null, 'cap', 'skullcap', 'band', 'muffs', 'flower', null],
  natal: ['beanie', 'beanie', 'flaps', 'gorro', 'gorro', 'muffs', 'skullcap', 'beanie'],
  praia: [null, 'straw', 'straw', 'cap', 'bucket', 'flower', null, 'band'],
  serra: ['ranger', 'ranger', 'bucket', 'cap', 'skullcap', null, 'band'],
  mistico: ['pointed', 'pointed', 'pointed', 'pointed', 'slouch', 'slouch', 'tassel', 'hood', 'hood', null, 'flower']
}

const YOUNG = ['quiff', 'sweep', 'spiky', 'curls', 'afro', 'crest', 'bob', 'long', 'wavy', 'pony', 'buns', 'topbun', 'braid', 'crop'] as const
const GROWN = ['crop', 'quiff', 'sweep', 'curls', 'bob', 'long', 'wavy', 'pony', 'topbun', 'afro', 'braid', 'ring'] as const
const SMALL = ['bowl', 'pigtails', 'spiky', 'curls', 'buns', 'crop', 'bob', 'pony', 'afro'] as const
const AGED = ['ring', 'ring', 'bob', 'topbun', 'crop', 'curls'] as const
const BUSHY = new Set(['afro', 'curls', 'long', 'wavy', 'bob', 'pigtails', 'pony', 'braid'])
const SOFT = new Set(['bob', 'long', 'wavy', 'pony', 'buns', 'topbun', 'braid', 'pigtails'])
const COVER = new Set(['cap', 'beanie', 'skullcap', 'flaps', 'straw', 'bucket', 'ranger', 'gorro', 'cook', 'pointed', 'slouch', 'tassel', 'hood'])
const HIGH = new Set(['topbun', 'buns', 'crest', 'quiff', 'spiky'])
const DYED: [Dye, Dye][] = [['midnight', 'amber'], ['plum', 'lemon'], ['teal', 'cream'], ['violet', 'amber'], ['midnight', 'mint'], ['plum', 'cream'], ['amber', 'plum'], ['violet', 'lemon'], ['teal', 'amber'], ['midnight', 'rose']]
const BURIED: Record<string, readonly string[]> = { band: ['afro', 'bob', 'bowl', 'curls', 'wavy'], muffs: ['afro', 'curls', 'wavy'], flower: ['wavy'] }

const BUILDS: Record<Age, ShapeId[]> = {
  tot: ['tot'],
  child: ['child'],
  teen: ['teen', 'teen', 'small'],
  adult: ['regular', 'regular', 'tall', 'round', 'small', 'strong', 'regular', 'round'],
  elder: ['old', 'old', 'round']
}

const agesOf = (order: Order, luck: Luck): Age => {
  if (order.age) return order.age
  if (order.child) return luck() < 0.28 ? 'tot' : 'child'
  const roll = luck()
  return roll < 0.17 ? 'teen' : roll < 0.8 ? 'adult' : 'elder'
}

export function makeLook(order: Order, luck: Luck): Look {
  const { biome, pose } = order
  const age = agesOf(order, luck)
  const build = pick(luck, BUILDS[age])
  const neighbour = age === 'adult' ? pick(luck, ['regular', 'tall', 'round', 'small'] as ShapeId[]) : build
  const shape = blendShape(SHAPES[build], SHAPES[neighbour], luck() * 0.3)
  const wobble = () => 0.96 + luck() * 0.08
  shape.tall *= wobble()
  shape.head = [shape.head[0] * wobble(), shape.head[1] * wobble(), shape.head[2]]

  const seated = order.floor || pose === 'lie' || pose === 'sitGround'
  const swims = pose === 'swim'
  const suits = swims ? SUITS.praia.filter((suit) => suit.feet === 'barefoot') : (SUITS[biome] ?? SUITS.lucas).filter((suit) => !(seated && (suit.top === 'coat' || suit.legs === 'dress' || suit.legs === 'skirt')))
  const suit = pick(luck, suits)
  const [top, trim, bottom] = pick(luck, suit.colors)
  const pattern = pick(luck, suit.patterns)
  const parts = ['head', `nose:${pick(luck, ['button', 'button', 'long', 'wide'])}`]
  const [torso, hood] = suit.top.split('+')
  parts.push(`torso:${torso}`, `arm:${suit.arms}`)
  if (hood) parts.push('hood')
  if (suit.arms === 'short') parts.push('arm:bare')
  const { legs } = suit
  if (legs === 'trousers') parts.push('leg:trousers', 'pelvis')
  else if (legs === 'shorts') parts.push('leg:shorts', 'leg:bare', 'pelvis')
  else if (legs === 'skirt') parts.push('skirt', 'leg:bare')
  else parts.push('leg:bare')
  const skates = pose === 'skate'
  parts.push(`foot:${skates ? 'skate' : suit.feet}`)
  if (biome === 'serra' && legs === 'shorts') parts.push('socks')
  if (!skates && suit.feet === 'boot' && legs !== 'trousers') parts.push('bootcuff')

  const styles = age === 'tot' || age === 'child' ? SMALL : age === 'elder' ? AGED : age === 'teen' ? YOUNG : GROWN
  const rolled: string = pick(luck, styles)
  const gown = suit.legs === 'dress' || suit.legs === 'skirt' || suit.top === 'swimsuit'
  let hair = suit.top === 'bare' && SOFT.has(rolled) ? 'crop' : gown && rolled === 'ring' ? 'bob' : rolled
  let hat = swims ? null : pick(luck, HATS[biome])
  if (seated && hat && ['straw', 'ranger', 'bucket'].includes(hat)) hat = null
  if (pose === 'lie' && (hat === 'pointed' || hat === 'slouch')) hat = null
  if (hat === 'hood') hair = 'crop'
  if (hat && COVER.has(hat) && HIGH.has(hair)) hair = BUSHY.has(hair) ? hair : 'crop'
  if (hat === 'flower' && !SOFT.has(hair)) hat = null
  if (hat === 'flaps' && BUSHY.has(hair)) hair = 'crop'
  if (hat && BURIED[hat]?.includes(hair)) hat = null
  parts.push(`hair:${hair}`)
  if (hat) parts.push(`hat:${hat}`)
  const bearded = age !== 'tot' && age !== 'child' && age !== 'teen' && !SOFT.has(rolled) && luck() < (age === 'elder' ? 0.7 : 0.42) && !gown
  if (bearded) parts.push(`beard:${pick(luck, biome === 'mistico' && age === 'elder' ? ['flow', 'flow', 'flow', 'beard'] : ['beard', 'goatee', 'moustache', 'moustache'])}`)
  const wearing = luck()
  if (biome === 'praia' ? wearing < 0.34 : wearing < 0.08) parts.push('eyes:shades')
  else if (wearing > (age === 'elder' ? 0.5 : biome === 'mistico' ? 0.68 : 0.84)) parts.push('eyes:glasses')
  const carried = pick(luck, suit.gear ?? [[]])
  for (const piece of hat === 'hood' && suit.top !== 'coat' ? ['cloak'] : carried) if (!(seated && (piece === 'backpack' || piece === 'cloak'))) parts.push(`gear:${piece}`)
  if (swims ? luck() < 0.66 : biome === 'praia' && age === 'tot' && !seated && luck() < 0.6) parts.push('gear:float')

  const skin = tone(pick(luck, SKIN))
  const natural: HairTone[] = age === 'elder' ? ['silver', 'snow', 'silver', 'coffee'] : biome === 'lucas' && age !== 'child' && age !== 'tot' ? ['ink', 'coffee', 'chestnut', 'copper', 'blond', 'pink', 'sky', 'violet', 'honey'] : ['ink', 'ink', 'coffee', 'chestnut', 'copper', 'honey', 'blond']
  const pairs: [Dye, Dye][] = [['red', 'white'], ['lemon', 'navy'], ['teal', 'cream'], ['coral', 'cream'], ['blue', 'lemon'], ['violet', 'rose'], ['green', 'cream'], ['orange', 'white']]
  let [extra, edge] = pick(luck, pairs)
  if (hat === 'straw') [extra, edge] = ['lemon', pick(luck, ['red', 'navy', 'coral', 'teal'] as Dye[])]
  if (hat === 'ranger') [extra, edge] = [pick(luck, ['tan', 'khaki', 'cocoa'] as Dye[]), pick(luck, ['red', 'pine', 'navy'] as Dye[])]
  if (biome === 'mistico') [extra, edge] = pick(luck, DYED.filter(([cloth]) => cloth !== top))
  if (hat === 'gorro') [extra, edge] = [pick(luck, ['red', 'red', 'green'] as Dye[]), 'white']
  const gloved = biome === 'natal'
  const tones = new Float32Array(ZONES * 3)
  const paint = (zone: number, value: readonly number[]) => tones.set(value, zone * 3)
  paint(ZONE.skin, skin)
  paint(ZONE.hair, tone(HAIR[pick(luck, natural)]))
  paint(ZONE.top, tone(DYE[top]))
  paint(ZONE.trim, tone(DYE[trim]))
  paint(ZONE.bottom, tone(DYE[bottom]))
  paint(ZONE.shoe, tone(DYE[skates ? pick(luck, ['white', 'white', 'cocoa', 'red'] as Dye[]) : pick(luck, suit.shoes)]))
  paint(ZONE.extra, tone(DYE[extra]))
  paint(ZONE.edge, tone(DYE[edge]))
  paint(ZONE.leg, suit.tights ? tone(DYE[bottom]) : skin)
  paint(ZONE.hand, gloved ? tone(DYE[edge === 'white' || edge === 'cream' ? extra : edge]) : skin)
  paint(ZONE.item, tone('#ff5a5a'))
  paint(ZONE.sole, tone('#f4f2ff'))
  paint(ZONE.white, tone('#ffffff'))
  paint(ZONE.ink, tone('#2f2947'))
  paint(ZONE.metal, tone('#aebfe0'))
  paint(ZONE.plain, [1, 1, 1])
  return { shape, build, age, parts, tones, pattern: PATTERNS.indexOf(pattern), hat: !!hat && COVER.has(hat), heel: skates ? 0.058 : suit.feet === 'sandal' ? 0.018 : 0, tuft: hair === 'pony' || hair === 'braid' || hair === 'pigtails' || hat === 'gorro' || hat === 'beanie' || hat === 'tassel' ? 1 : hat === 'pointed' || hat === 'hood' ? 0.7 : 0.4, skates, float: parts.includes('gear:float') }
}
