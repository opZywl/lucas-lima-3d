import type { BiomeId, Text } from '../types.ts'

export type HappeningId = 'balloons' | 'meteors' | 'bombs' | 'tornado' | 'storm' | 'fireworks' | 'sleigh' | 'blizzard' | 'treasure' | 'boulder' | 'party' | 'sheep' | 'hunt' | 'books' | 'lesson' | 'ether' | 'brooms'

export interface Entry {
  id: HappeningId
  biomes: readonly BiomeId[]
  seconds: number
  goal: number
  weight: number
  reach: number
  sea?: boolean
  name: Text
  task: Text
  other?: Partial<Record<BiomeId, { name: Text; task: Text }>>
}

const ALL: readonly BiomeId[] = ['lucas', 'natal', 'praia', 'serra', 'mistico']

export const ROSTER: readonly Entry[] = [
  {
    id: 'balloons',
    biomes: ALL,
    seconds: 45,
    goal: 20,
    weight: 1,
    reach: 220,
    name: { en: 'BALLOONS.', pt: 'BALÕES.' },
    task: { en: 'Pop 20 before the time runs out', pt: 'Estoure 20 antes do tempo acabar' }
  },
  {
    id: 'meteors',
    biomes: ALL,
    seconds: 70,
    goal: 8,
    weight: 1.1,
    reach: 0,
    name: { en: 'SHOOTING STARS.', pt: 'CHUVA DE ESTRELAS.' },
    task: { en: 'Pick up 8 stars where they land', pt: 'Pegue 8 estrelas onde elas caírem' }
  },
  {
    id: 'bombs',
    biomes: ['lucas', 'praia'],
    seconds: 40,
    goal: 40,
    weight: 1,
    reach: 0,
    name: { en: 'BOMB RAIN.', pt: 'CHUVA DE BOMBAS.' },
    task: { en: 'Stay in one piece for 40 seconds', pt: 'Fique inteiro por 40 segundos' }
  },
  {
    id: 'tornado',
    biomes: ['serra', 'praia'],
    seconds: 75,
    goal: 3,
    weight: 1.1,
    reach: 260,
    name: { en: 'TORNADO.', pt: 'TORNADO.' },
    task: { en: 'Drive into it and fly 3 times', pt: 'Entre nele e voe 3 vezes' }
  },
  {
    id: 'storm',
    biomes: ['lucas', 'serra', 'mistico'],
    seconds: 75,
    goal: 5,
    weight: 1,
    reach: 0,
    name: { en: 'THUNDERSTORM.', pt: 'TEMPESTADE.' },
    task: { en: 'Be in the ring when lightning strikes, 5 times', pt: 'Esteja no círculo quando o raio cair, 5 vezes' }
  },
  {
    id: 'fireworks',
    biomes: ['lucas', 'praia', 'mistico'],
    seconds: 60,
    goal: 6,
    weight: 1,
    reach: 260,
    name: { en: 'FIREWORKS.', pt: 'FOGOS.' },
    task: { en: 'Ram the box to launch more, 6 times', pt: 'Bata na caixa para soltar mais, 6 vezes' }
  },
  {
    id: 'sleigh',
    biomes: ['natal'],
    seconds: 80,
    goal: 8,
    weight: 1.2,
    reach: 260,
    name: { en: 'SLEIGH DROP.', pt: 'TRENÓ NO CÉU.' },
    task: { en: 'Smash 8 gifts. Some are not gifts', pt: 'Quebre 8 presentes. Nem todos são presentes' }
  },
  {
    id: 'blizzard',
    biomes: ['natal'],
    seconds: 80,
    goal: 8,
    weight: 1,
    reach: 170,
    name: { en: 'BLIZZARD.', pt: 'NEVASCA.' },
    task: { en: 'Follow the 8 lanterns home', pt: 'Siga as 8 lanternas até a vila' }
  },
  {
    id: 'treasure',
    biomes: ['praia'],
    seconds: 90,
    goal: 3,
    weight: 1.1,
    reach: 220,
    name: { en: 'TREASURE.', pt: 'TESOURO.' },
    task: { en: 'Follow the hopping dots to 3 chests', pt: 'Siga as bolinhas que pulam e ache 3 baús' }
  },
  {
    id: 'boulder',
    biomes: ['serra', 'natal'],
    seconds: 60,
    goal: 1,
    weight: 1,
    reach: 300,
    name: { en: 'RUNAWAY BOULDER.', pt: 'PEDRA SOLTA.' },
    task: { en: 'Reach the flags before it reaches you', pt: 'Chegue às bandeiras antes que ela alcance você' },
    other: { natal: { name: { en: 'GIANT SNOWBALL.', pt: 'BOLA DE NEVE GIGANTE.' }, task: { en: 'Reach the flags before it reaches you', pt: 'Chegue às bandeiras antes que ela alcance você' } } }
  },
  {
    id: 'hunt',
    biomes: ['praia', 'serra'],
    seconds: 90,
    goal: 3,
    weight: 1.3,
    reach: 0,
    sea: true,
    name: { en: 'THE CHASE.', pt: 'A CAÇADA.' },
    task: { en: 'Ram the three ships before they catch it', pt: 'Bata nos três navios antes que peguem o dragão' }
  },
  {
    id: 'party',
    biomes: ALL,
    seconds: 60,
    goal: 10,
    weight: 0.9,
    reach: 140,
    name: { en: 'STREET PARTY.', pt: 'FESTA NA RUA.' },
    task: { en: 'Drive over 10 lit tiles', pt: 'Passe por cima de 10 pisos acesos' }
  },
  {
    id: 'sheep',
    biomes: ['serra'],
    seconds: 90,
    goal: 6,
    weight: 1.1,
    reach: 240,
    name: { en: 'LOST SHEEP.', pt: 'OVELHAS SOLTAS.' },
    task: { en: 'Drive close to 6 sheep, take them to the pen', pt: 'Passe perto de 6 ovelhas e leve ao cercado' }
  },
  {
    id: 'books',
    biomes: ['mistico'],
    seconds: 90,
    goal: 15,
    weight: 1.3,
    reach: 260,
    name: { en: 'RUNAWAY BOOKS.', pt: 'LIVROS FUJÕES.' },
    task: { en: 'Catch 15. Honk and they play dead', pt: 'Pegue 15. Buzina e eles se fingem de mortos' }
  },
  {
    id: 'lesson',
    biomes: ['mistico'],
    seconds: 90,
    goal: 3,
    weight: 1.2,
    reach: 200,
    name: { en: 'SPELL CLASS.', pt: 'AULA DE FEITIÇO.' },
    task: { en: 'Drive along 3 signs of light', pt: 'Passe por cima de 3 sinais de luz' }
  },
  {
    id: 'ether',
    biomes: ['mistico'],
    seconds: 55,
    goal: 15,
    weight: 1.7,
    reach: 0,
    sea: true,
    name: { en: 'ETHER RAIN.', pt: 'CHUVA DO ÉTER.' },
    task: { en: 'Catch 15 stars. They are in no hurry', pt: 'Pegue 15 estrelas. Elas não têm pressa' }
  },
  {
    id: 'brooms',
    biomes: ['mistico'],
    seconds: 90,
    goal: 18,
    weight: 1.3,
    reach: 200,
    name: { en: 'BROOM RACE.', pt: 'CORRIDA DE VASSOURAS.' },
    task: { en: 'Follow the lanterns and get there first', pt: 'Siga as lanternas e chegue na frente' }
  }
]

export const entryOf = (id: string) => ROSTER.find((entry) => entry.id === id) ?? null

export const wordsOf = (entry: Entry, biome: BiomeId, goal = entry.goal): { name: Text; task: Text } => {
  const { name, task } = entry.other?.[biome] ?? entry
  if (goal === entry.goal) return { name, task }
  const counted = (text: string) => text.replace(String(entry.goal), String(goal))
  return { name, task: { en: counted(task.en), pt: counted(task.pt) } }
}
