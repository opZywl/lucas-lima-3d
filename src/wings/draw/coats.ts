import { TONES } from '../../life/draw/board.ts'
import { tone } from '../../people/draw/tone.ts'

export const KINS = ['gull', 'dove', 'toucan', 'macaw', 'owl', 'goose', 'penguin', 'dolphin', 'whale', 'turtle', 'dragon'] as const
export type Kin = (typeof KINS)[number]

const ZONES = ['fur', 'soft', 'dark', 'ink', 'white', 'blush', 'gear', 'bell', 'mark', 'horn'] as const
type Coat = Partial<Record<(typeof ZONES)[number], string>>

const BASE: Required<Coat> = { fur: '#ffffff', soft: '#ffffff', dark: '#4a4a78', ink: '#2b2540', white: '#ffffff', blush: '#ff8f9f', gear: '#f23b36', bell: '#ffc956', mark: '#b9a6f0', horn: '#ffa52e' }

export const COATS: Record<Kin, readonly Coat[]> = {
  gull: [{ fur: '#9fb6e6', bell: '#3d7dfa', gear: '#ff5a4a' }, { fur: '#b9c4ec', bell: '#f23b36', gear: '#ff5a4a' }],
  dove: [{ fur: '#f6f1ff', gear: '#ff8a7a', horn: '#ff9f6b' }, { fur: '#ffe9ef', mark: '#ff9fb8', gear: '#ff8a7a', horn: '#ff9f6b' }, { fur: '#cfd8ff', soft: '#eef2ff', mark: '#8a7fe0', gear: '#ff8a7a', horn: '#ff9f6b' }],
  toucan: [{ fur: '#3a3274', soft: '#fff3d6', dark: '#2b2540', horn: '#ff8a1f', bell: '#ffb52e', mark: '#3fb8ff', gear: '#ff4f5e' }],
  macaw: [{ fur: '#ff4438', soft: '#ff6a5c', dark: '#3a3358', gear: '#2f7bff', bell: '#ffc52e' }, { fur: '#2f8bff', soft: '#ffc52e', dark: '#3a3358', gear: '#3b5cf0', bell: '#46c3ff' }],
  owl: [{ fur: '#a86a45', soft: '#ffe6bf', dark: '#6f4236', mark: '#d99a62', horn: '#ffb02e', gear: '#ffcf4a' }, { fur: '#f3f0ff', soft: '#ffffff', dark: '#a9a3d8', mark: '#cfc8f2', horn: '#ffb02e', gear: '#8b62f2' }],
  goose: [{ dark: '#4a4a78', horn: '#ff9f2e' }],
  penguin: [{ fur: '#3f3f86', horn: '#ff9f2e', gear: '#f23b36' }, { fur: '#37477f', horn: '#ff9f2e', gear: '#37b85f' }, { fur: '#4a3f86', horn: '#ff9f2e', gear: '#3d7dfa' }],
  dolphin: [{ fur: '#4aa6f0', soft: '#eaf7ff' }, { fur: '#6f8cf2', soft: '#eef0ff' }, { fur: '#39b8d8', soft: '#e6fbff' }],
  whale: [{ fur: '#3f63d8', soft: '#e6efff', mark: '#9db6ff' }],
  turtle: [{ fur: '#5fd08a', soft: '#ffe9b0', gear: '#e08a3c', mark: '#b8622f', bell: '#ffb85c' }, { fur: '#8ad65c', soft: '#fff0b8', gear: '#4f9f6a', mark: '#33774d', bell: '#8fd88f' }],
  dragon: [
    { fur: '#7a55e8', soft: '#ffe9cf', dark: '#3a2a78', gear: '#ff7f9e', bell: '#fff27a', mark: '#ffb84d', horn: '#fff4dc' },
    { fur: '#33c5a4', soft: '#fff3cf', dark: '#1f6f68', gear: '#ffd257', bell: '#ffffff', mark: '#ff8f5a', horn: '#fff4dc' },
    { fur: '#ff8a4a', soft: '#fff0d2', dark: '#a2453a', gear: '#7fd4ff', bell: '#ffffff', mark: '#ffd257', horn: '#fff4dc' }
  ]
}

export function coat(kin: Kin, pick: number): Float32Array {
  const own = { ...BASE, ...COATS[kin][pick % COATS[kin].length] }
  const out = new Float32Array(TONES * 4)
  ZONES.forEach((zone, i) => {
    tone(own[zone]).forEach((c, k) => (out[i * 4 + k] = c))
    out[i * 4 + 3] = 1
  })
  return out
}
