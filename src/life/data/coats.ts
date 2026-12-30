import { tone } from '../../people/draw/tone.ts'
import { TONES } from '../draw/board.ts'
import type { Dice } from '../mind/dice.ts'
import type { SpeciesId, Triple } from '../types.ts'

type Zone = 'fur' | 'soft' | 'dark' | 'ink' | 'white' | 'blush' | 'gear' | 'bell' | 'mark' | 'horn'
type Coat = Partial<Record<Zone, string>>

const BASE: Record<Zone, string> = {
  fur: '#d1955e', soft: '#fff1dc', dark: '#94593c', ink: '#2b2540', white: '#ffffff', blush: '#ff8f9f', gear: '#f23b36', bell: '#ffc956', mark: '#94593c', horn: '#f2d9a6'
}

const COLLARS = ['#f23b36', '#3d7dfa', '#37b85f', '#ffb52e', '#8b62f2']

export const COATS: Record<SpeciesId, readonly Coat[]> = {
  capybara: [
    { fur: '#d1955e', soft: '#ffdca4', dark: '#94593c', gear: '#ff9b2e', bell: '#6cc04a' },
    { fur: '#b97b4b', soft: '#f6cb92', dark: '#7d4a35', mark: '#7d4a35', gear: '#ff9b2e', bell: '#6cc04a' },
    { fur: '#e0a76d', soft: '#ffe6b8', dark: '#a5684a', mark: '#a5684a', gear: '#ff9b2e', bell: '#6cc04a' }
  ],
  sheep: [
    { fur: '#fff8ec', soft: '#ffd9b4', dark: '#7d6a9c', mark: '#4c3f70' },
    { fur: '#ffeecd', soft: '#ffd0a4', dark: '#7d6a9c', mark: '#4c3f70' },
    { fur: '#fff8ec', soft: '#6f5c8e', dark: '#6f5c8e', mark: '#3f3462', ink: '#1c1733', blush: '#ff8f9f' },
    { fur: '#7b6796', soft: '#ffd9b4', dark: '#54447a', mark: '#362c58' }
  ],
  reindeer: [
    { fur: '#c98550', soft: '#ffe9cc', dark: '#5a3f4e' },
    { fur: '#b06f45', soft: '#ffe2c0', dark: '#4c3648' },
    { fur: '#dca066', soft: '#fff1da', dark: '#6b4a52' }
  ],
  dog: [
    { fur: '#e9a45a', soft: '#fff0d6', dark: '#c07338', mark: '#e9a45a' },
    { fur: '#fff4e2', soft: '#ffffff', dark: '#9a6040', mark: '#9a6040' },
    { fur: '#574a78', soft: '#fff0d6', dark: '#40355f', mark: '#e9a45a' }
  ],
  cat: [
    { fur: '#ff9f4d', mark: '#e57431' },
    { fur: '#a9adcb', soft: '#ffffff', mark: '#7f84ae' },
    { fur: '#4e4470', soft: '#ffffff', mark: '#4e4470' },
    { fur: '#fff4e2', soft: '#ffffff', mark: '#ff9f4d' }
  ],
  fox: [{ fur: '#ff7f3a', soft: '#fff4e4', dark: '#51365a', mark: '#e0602a' }],
  hare: [
    { fur: '#cdb7a8', soft: '#fff6ea' },
    { fur: '#e6cfae', soft: '#fff6ea' },
    { fur: '#ab8d7c', soft: '#ffeeda' }
  ],
  goat: [
    { fur: '#fff6e4', soft: '#f6dcb6', dark: '#7a5f86', mark: '#3d3152', horn: '#d8a968' },
    { fur: '#d88d4e', soft: '#ffe2b2', dark: '#7a4a4c', mark: '#3a2740', horn: '#f0cf94' },
    { fur: '#c3c8de', soft: '#fff1e2', dark: '#66608e', mark: '#352b50', horn: '#caa27c' },
    { fur: '#fff6e4', soft: '#a27a66', dark: '#6d5068', mark: '#33263f', horn: '#d6a566' },
    { fur: '#a8683f', soft: '#fff0d2', dark: '#5d3a47', mark: '#33223a', horn: '#f0cf94' }
  ],
  crab: [
    { fur: '#ff5a45', soft: '#ffc9a0', mark: '#ffa98a' },
    { fur: '#ff8436', soft: '#ffe0a8', mark: '#ffc27a' },
    { fur: '#ff5a45', soft: '#ffc9a0', mark: '#ffa98a' },
    { fur: '#4fa6ff', soft: '#d5f0ff', mark: '#a5d8ff' }
  ]
}

const SNOWY: Partial<Record<SpeciesId, Coat>> = {
  fox: { fur: '#eef3ff', soft: '#ffffff', dark: '#8ea2da', mark: '#cfdcff' },
  hare: { fur: '#f3f6ff', soft: '#ffffff', dark: '#9fb0dd' }
}

const COLLARED = new Set<SpeciesId>(['dog', 'cat'])

export const ruddy = (id: SpeciesId, pick: number) => {
  const { fur = BASE.fur } = COATS[id][pick % COATS[id].length]
  const [red, , blue] = tone(fur)
  return red > blue * 2
}

const EMBER = 0.3

export function warmed(tones: Float32Array, amount: number, out: Float32Array, at: number) {
  out.set(tones, at)
  const own = 1 + (amount * EMBER) / Math.max(EMBER, tones[0])
  for (let i = 3; i < tones.length; i += 4) out[at + i] = own
}

export function dyed(id: SpeciesId, pick: number, tint: Triple, snow: boolean, random: Dice): Float32Array {
  const coats = COATS[id]
  const coat = { ...BASE, ...((snow && SNOWY[id]) || coats[pick % coats.length]) }
  if (COLLARED.has(id)) coat.gear = COLLARS[Math.floor(random() * COLLARS.length)]
  const out = new Float32Array(TONES * 4)
  ;(Object.keys(BASE) as Zone[]).forEach((zone, i) => {
    const furry = zone === 'fur' || zone === 'soft' || zone === 'mark'
    tone(coat[zone]).forEach((c, k) => (out[i * 4 + k] = furry ? c * tint[k] : c))
    out[i * 4 + 3] = 1
  })
  return out
}
