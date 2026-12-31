import type { BiomeId, Text } from '../../types'
import type { IconName } from '../icons'

const BLADE = '#9fe8ff'

export interface Landmark {
  id: string
  x: number
  z: number
  top: number
  tip: number
  icon: IconName
  name: Text
  line: Text
  reach: number
  tone: string
  place?: string
  wide: number
  up: number
  down: number
}

export const CRESTS: readonly Landmark[] = [
  { id: 'sanctuary', x: -606, z: -40, top: 196, tip: 84, wide: 156, up: 118, down: 52, icon: 'crown', name: { en: 'SANCTUARY.', pt: 'SANTUÁRIO.' }, line: { en: 'a crown of blades around something asleep', pt: 'uma coroa de lâminas em volta de algo que dorme' }, reach: 60, tone: BLADE, place: 'sanctuary' },
  { id: 'lair', x: 270, z: -332, top: 201, tip: 106, wide: 164, up: 116, down: 62, icon: 'skull', name: { en: 'SKULL PEAK.', pt: 'PICO DA CAVEIRA.' }, line: { en: 'eyes lit: he is in there', pt: 'olhos acesos: ele está lá dentro' }, reach: 60, tone: '#b9a8ff', place: 'lair' },
  { id: 'vesper', x: 296, z: 110, top: 108, tip: 36, wide: 96, up: 98, down: 44, icon: 'castle', name: { en: 'VESPER CASTLE.', pt: 'CASTELO DE VÉSPER.' }, line: { en: 'the hats are the towers', pt: 'os chapéus são as torres' }, reach: 40, tone: '#ffd68a', place: 'vesper' },
  { id: 'alva', x: 331, z: -82, top: 50, tip: 24, wide: 60, up: 30, down: 26, icon: 'haven', name: { en: 'DAYSTAR CASTLE.', pt: "CASTELO D'ALVA." }, line: { en: 'no monster gets past the gate', pt: 'nenhum monstro passa do portão' }, reach: 26, tone: '#ffe9b8', place: 'alva' },
  { id: 'ilheu', x: -512, z: 140, top: 62, tip: 30, wide: 66, up: 78, down: 70, icon: 'islet', name: { en: 'ILHÉU.', pt: 'ILHÉU.' }, line: { en: 'an islet that breathes', pt: 'uma ilhota que respira' }, reach: 60, tone: '#8dff9e' },
  { id: 'fleet', x: -545, z: -189, top: 58, tip: 33, wide: 84, up: 58, down: 34, icon: 'hook', name: { en: 'HOOK FLEET.', pt: 'FROTA DO GANCHO.' }, line: { en: 'they hunt dragons from this barge', pt: 'é desta barcaça que eles caçam dragões' }, reach: 46, tone: '#ff8a3d' },
  { id: 'hunters', x: -97, z: -272, top: 26, tip: 12, wide: 64, up: 36, down: 28, icon: 'tent', name: { en: 'HOOK CAMP.', pt: 'ACAMPAMENTO DO GANCHO.' }, line: { en: 'cages, watchtowers and a dragon to set free', pt: 'jaulas, torres de vigia e um dragão para soltar' }, reach: 30, tone: '#ff8a3d' },
  { id: 'clash', x: -185, z: 500, top: 10, tip: 0, wide: 1, up: 1, down: 1, icon: 'wave', name: { en: 'THE DEEP DUEL.', pt: 'O DUELO DAS PROFUNDEZAS.' }, line: { en: 'two giants of the deep meet here', pt: 'dois gigantes do fundo do mar se encontram aqui' }, reach: 60, tone: '#6fb7ff' }
]

export const NAMES: Record<BiomeId, { x: number; z: number; top: number }> = {
  lucas: { x: 0, z: 150, top: 14 },
  natal: { x: 0, z: -415, top: 100 },
  praia: { x: -42, z: 402, top: 0 },
  serra: { x: -350, z: 100, top: 24 },
  mistico: { x: 262, z: 214, top: 18 }
}
