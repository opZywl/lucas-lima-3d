import { TONES } from '../../life/draw/board.ts'
import { tone } from '../../people/draw/tone.ts'

export const PROPS = ['post', 'judge', 'owlet', 'broom', 'cape', 'hat', 'picnic', 'wares', 'cat', 'books', 'quilt', 'glass', 'mug', 'camp', 'letter'] as const
export type Prop = (typeof PROPS)[number]

const ZONES = ['fur', 'soft', 'dark', 'ink', 'white', 'blush', 'gear', 'bell', 'mark', 'horn'] as const
export type Zone = (typeof ZONES)[number]
export type Coat = Partial<Record<Zone, string | readonly [string, number]>>

const BASE: Record<Zone, string | readonly [string, number]> = { fur: '#ffffff', soft: '#ffffff', dark: '#4a4a78', ink: '#241d44', white: '#fff8ee', blush: '#ff8f9f', gear: '#f23b36', bell: '#ffc956', mark: '#b9a6f0', horn: '#ffb02e' }

export const POST: readonly Coat[] = [
  { fur: ['#fff1dc', 0.1], soft: ['#fffaf0', 0.14], dark: ['#a995e4', 0.1], mark: '#c49a6c', gear: '#3f62d8', bell: ['#ffcf5a', 1.7], blush: '#ff9fb0', horn: ['#ffb52e', 0.2] },
  { fur: ['#d9c9f6', 0.1], soft: ['#fff6ea', 0.14], dark: ['#8a74d6', 0.1], mark: '#b98a62', gear: '#3f62d8', bell: ['#ffd36a', 1.7], blush: '#ff9fb0', horn: ['#ffb52e', 0.2] },
  { fur: ['#ffe2d2', 0.1], soft: ['#fff7ee', 0.14], dark: ['#c08ad0', 0.1], mark: '#b98a62', gear: '#2f7f95', bell: ['#ffc64e', 1.7], blush: '#ff8fa8', horn: ['#ffb52e', 0.2] }
]
export const JUDGE: readonly Coat[] = [
  { fur: ['#4a5cc4', 0.12], soft: ['#ffb56b', 0.3], dark: ['#3a45a0', 0.1], mark: '#3a45a0', white: ['#fff0d4', 0.2], bell: ['#ffa22e', 1.9], horn: ['#ffb52e', 0.25] },
  { fur: ['#8557c2', 0.12], soft: ['#ffc07a', 0.3], dark: ['#5a3aa0', 0.1], mark: '#5a3aa0', white: ['#fff0d4', 0.2], bell: ['#ffb83a', 1.9], horn: ['#ffb52e', 0.25] },
  { fur: ['#2f8ba0', 0.12], soft: ['#ffc078', 0.3], dark: ['#23607f', 0.1], mark: '#23607f', white: ['#fff0d4', 0.2], bell: ['#ffa22e', 1.9], horn: ['#ffb52e', 0.25] }
]
export const OWLET: readonly Coat[] = [
  { fur: ['#f4ecff', 0.1], soft: ['#ffffff', 0.12], dark: '#a79bd0', mark: '#cfc0ee', bell: ['#ffe27a', 1.5], blush: '#ff9fb8', horn: ['#ff9f3e', 0.2] },
  { fur: ['#ffe9c8', 0.1], soft: ['#fffaf0', 0.12], dark: '#d59a6a', mark: '#f0c894', bell: ['#ffd85e', 1.5], blush: '#ff9fb0', horn: ['#ff9f3e', 0.2] },
  { fur: ['#bfe6e2', 0.1], soft: ['#f4fffb', 0.12], dark: '#4f9fae', mark: '#8fcfd0', bell: ['#ffe27a', 1.5], blush: '#ff9fb8', horn: ['#ff9f3e', 0.2] }
]
export const BROOM: readonly Coat[] = [
  { fur: '#f2bd58', soft: '#ffe08e', dark: '#6b4a7c', mark: '#a8708a', gear: '#e0507e', blush: '#35b096', bell: ['#ffbe5e', 2.2], horn: '#e8b04e', white: ['#fff0c8', 2.6] },
  { fur: '#e8a85a', soft: '#ffd487', dark: '#4f3a78', mark: '#7f5a9c', gear: '#2f9a86', blush: '#7fffd0', bell: ['#ffc873', 2.2], horn: '#e8b04e', white: ['#d2b8ff', 2.4] },
  { fur: '#f6cb74', soft: '#fff0b4', dark: '#6b4a7c', mark: '#c08a72', gear: '#4f62d0', blush: '#ff9ae0', bell: ['#ffb95a', 2.2], horn: '#e8b04e', white: ['#a8ffe0', 2.2] }
]

export const GOODS = {
  picnic: { fur: '#f0567c', soft: '#fff1dc', dark: '#c9824e', ink: '#5a3a8c', white: '#fff8ee', blush: '#ff8f9f', gear: '#2fa59a', bell: ['#ffc85e', 1.5], mark: '#f0b65e', horn: ['#ffc74e', 0.1] },
  wares: { fur: '#f0567c', soft: '#ffe3a8', dark: '#7a4fc0', ink: '#3a2f7a', white: ['#8affe0', 1.5], blush: ['#ff7fc8', 1.5], gear: '#2f9fb0', bell: ['#ffbe54', 1.7], mark: '#a86ad0', horn: ['#ffc74e', 0.15] },
  cat: { fur: '#f7a64e', soft: '#fff1dc', dark: '#d9743e', ink: '#241d44', white: '#fff8ee', blush: '#ff8f9f', gear: '#6f4ad0', bell: ['#c8ff7a', 0.9], mark: '#a98af0', horn: ['#ffc74e', 0.2] },
  books: { fur: '#d8476a', soft: '#f0a83e', dark: '#3f55b8', ink: '#4a3f8c', white: ['#fff2d8', 0.15], blush: '#ff8fb0', gear: '#2f9a9a', bell: ['#ffc45a', 2], mark: '#7a56d6', horn: ['#ffc74e', 0.15] },
  quilt: { fur: '#6f82f0', soft: '#ffe0a0', dark: '#4a4fb0', ink: '#3a2f6a', white: '#fff8ee', blush: '#ff8fa8', gear: '#3fb0a4', bell: ['#ffe07a', 0.8], mark: '#b08af0', horn: ['#ffc74e', 0.15] },
  glass: { fur: '#ffffff', dark: '#3f4a9a', gear: '#e0507e', bell: ['#a8f0ff', 0.7], horn: ['#ffc74e', 0.15] },
  mug: { white: '#fff8ee', gear: '#ff7f6a', bell: ['#ffc05a', 1.1], horn: ['#ffc74e', 0.15] },
  camp: { fur: '#6f4ad0', soft: '#ffd97a', dark: '#4a4fb0', white: '#fff4e0', blush: '#e0507e', gear: '#2fa59a', bell: ['#c8ff8a', 1.7], mark: '#b87ad0', horn: ['#ffc74e', 0.15] },
  letter: { fur: ['#fff0d6', 0.42], soft: ['#ffdba6', 0.36], dark: '#6a5ac8', ink: '#3a2f7a', white: ['#fffaf0', 0.5], blush: ['#ff4f72', 0.3], gear: ['#27b3a4', 0.25], bell: ['#ffdf7e', 1.9], mark: ['#b9a0ff', 0.4], horn: ['#ffc74e', 0.4] }
} satisfies Partial<Record<Prop, Coat>>

const CLOTHS: readonly (readonly [string, string, string])[] = [
  ['#2d3f92', '#8f7cf0', '#ffcf62'],
  ['#8a3f8c', '#ffb0a0', '#ffcf62'],
  ['#1f7f8c', '#a8f0d8', '#ffe08a'],
  ['#e08a2e', '#fff0c8', '#7a3f8c'],
  ['#6f4ad0', '#ffb8e0', '#ffe08a'],
  ['#c23f6e', '#ffd9a8', '#ffe08a']
]
export const CLOTH_COUNT = CLOTHS.length
export const cloak = (pick: number): Coat => {
  const [outer, inner, gold] = CLOTHS[pick % CLOTHS.length]
  return { fur: outer, soft: inner, mark: inner, horn: gold, bell: [gold, 0.55], gear: gold }
}

export function dye(coat: Coat): Float32Array {
  const out = new Float32Array(TONES * 4)
  ZONES.forEach((zone, i) => {
    const own = coat[zone] ?? BASE[zone]
    const [hex, glow] = typeof own === 'string' ? [own, 0] : own
    tone(hex).forEach((c, k) => (out[i * 4 + k] = c))
    out[i * 4 + 3] = 1 + glow
  })
  return out
}
