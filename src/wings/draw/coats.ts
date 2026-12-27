import { TONES } from '../../life/draw/board.ts'
import { tone } from '../../people/draw/tone.ts'

export const KINS = ['gull', 'dove', 'toucan', 'macaw', 'owl', 'goose', 'penguin', 'dolphin', 'whale', 'turtle', 'dragon', 'brasa', 'breu', 'ilheu', 'marulho', 'fossa', 'coal', 'net', 'crag'] as const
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
    { fur: '#ff8a4a', soft: '#fff0d2', dark: '#a2453a', gear: '#7fd4ff', bell: '#ffffff', mark: '#ffd257', horn: '#fff4dc' },
    { fur: '#8f6cf0', soft: '#fff0d8', dark: '#46318c', gear: '#ff9ab2', bell: '#fff27a', mark: '#ffc25e', horn: '#fff4dc' },
    { fur: '#3fb9e8', soft: '#eefbff', dark: '#23608f', gear: '#ffb27a', bell: '#ffffff', mark: '#ffe066', horn: '#fff4dc' },
    { fur: '#f06a9c', soft: '#fff0e6', dark: '#8f3260', gear: '#ffd98a', bell: '#ffffff', mark: '#8fe0d0', horn: '#fff4dc' },
    { fur: '#7cc24a', soft: '#fffbd6', dark: '#3f7440', gear: '#ff9f6b', bell: '#ffffff', mark: '#ffd84f', horn: '#fff4dc' },
    { fur: '#f2c14a', soft: '#fff8e0', dark: '#a8682c', gear: '#8fc8ff', bell: '#ffffff', mark: '#ff8f6b', horn: '#fff4dc' }
  ],
  brasa: [
    { fur: '#d96a3a', soft: '#ffecc6', dark: '#8f3a4c', gear: '#ffbe4a', bell: '#ffae1a', mark: '#ff6b57', horn: '#fff0d0', blush: '#ff8d7a' },
    { fur: '#c94a3a', soft: '#ffe7cf', dark: '#6d2b5c', gear: '#ffd27a', bell: '#ffc02e', mark: '#ff8f5c', horn: '#ffe9c4', blush: '#ff8d8d' },
    { fur: '#f08d34', soft: '#fff3cf', dark: '#8a3d3a', gear: '#ff8f74', bell: '#ff9d1f', mark: '#ffd257', horn: '#fff4dc', blush: '#ff9d7a' }
  ],
  breu: [{ fur: '#0c0d19', soft: '#17132a', dark: '#100f1e', gear: '#5e1f30', bell: '#fff1cf', white: '#cfc6f2', mark: '#ff7a2e', horn: '#a89a86', ink: '#07070e', blush: '#6e2436' }],
  ilheu: [{ fur: '#5d6d86', soft: '#8ecb62', dark: '#3f9d68', ink: '#23264a', white: '#ffffff', blush: '#ff8ba0', gear: '#d9a873', bell: '#ffe08a', mark: '#4fd9cd', horn: '#f0dfc0' }],
  marulho: [{ fur: '#3f8a68', soft: '#f3b968', dark: '#235a57', gear: '#d0588f', bell: '#ffd046', mark: '#9fd04c', white: '#f6ecd4', horn: '#f0e2bd', blush: '#ff6d4a', ink: '#14263a' }],
  fossa: [{ fur: '#1f1b30', soft: '#6a5f92', dark: '#3a3455', gear: '#2a3f5a', bell: '#a9f4ff', mark: '#a24cff', white: '#d8ccff', horn: '#6f6690', blush: '#ff5fb0', ink: '#07060d' }],
  coal: [{ bell: '#ffb02e', dark: '#4a2338', mark: '#ff6a1f', gear: '#ffd25a' }],
  net: [{ horn: '#c9a873', gear: '#e0553a', white: '#f2e8d2' }],
  crag: [{ fur: '#5d6780', dark: '#8f9ab0', mark: '#8fc24a' }]
}

export const GLOWS: Partial<Record<Kin, Partial<Record<keyof Coat, number>>>> = {
  brasa: { bell: 0.35 },
  breu: { fur: -0.42, soft: -0.3, dark: -0.36, bell: 0.9, mark: 1.6, white: 0.42, horn: 0.12 },
  marulho: { bell: 0.7 },
  fossa: { bell: 2.4, mark: 1.5, white: 1.2 },
  coal: { bell: 2.6, mark: 2, gear: 2.4 },
  ilheu: { bell: 1.6, mark: 0.25, white: 0.1 }
}

export function coat(kin: Kin, pick: number): Float32Array {
  const own = { ...BASE, ...COATS[kin][pick % COATS[kin].length] }
  const out = new Float32Array(TONES * 4)
  ZONES.forEach((zone, i) => {
    tone(own[zone]).forEach((c, k) => (out[i * 4 + k] = c))
    out[i * 4 + 3] = 1 + (GLOWS[kin]?.[zone] ?? 0)
  })
  return out
}
