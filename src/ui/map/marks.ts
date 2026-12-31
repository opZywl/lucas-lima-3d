import type { PlaceBook, PlaceData } from '../../progress/places'
import { TONES } from '../../progress/tones'
import type { BiomeId, PanelRequest, Text } from '../../types'
import type { MapExit, MapPoint, WorldMap } from '../chart'
import type { IconName } from '../icons'
import { CRESTS } from './sites'

export const KINDS = ['project', 'contact', 'found', 'unknown', 'balloon', 'ramp', 'alive'] as const
export type Kind = (typeof KINDS)[number]

export interface Mark {
  id: string
  kind: Kind | 'crest' | 'region'
  x: number
  y: number
  z: number
  icon: IconName
  name: Text
  line: Text | null
  rank: number
  tone: string
  biome: BiomeId
  reach: number
  place?: string
  request?: PanelRequest
  from?: number
  until?: number
  tip?: number
}

export const CLOSE_UP = 2.1

const HOME = '#fafafa'

export const legend: Record<Kind, { name: Text; icon: IconName }> = {
  project: { name: { en: 'Projects', pt: 'Projetos' }, icon: 'projects' },
  contact: { name: { en: 'About me', pt: 'Sobre mim' }, icon: 'about' },
  found: { name: { en: 'Found', pt: 'Achados' }, icon: 'pin' },
  unknown: { name: { en: 'To find', pt: 'Por achar' }, icon: 'question' },
  balloon: { name: { en: 'Balloons', pt: 'Balões' }, icon: 'balloon' },
  ramp: { name: { en: 'Sea ramps', pt: 'Rampas' }, icon: 'ramp' },
  alive: { name: { en: 'Alive', pt: 'Vivos' }, icon: 'dragon' }
}

const biomeAt = (world: WorldMap, x: number, z: number) => {
  let best: BiomeId = 'lucas'
  let gap = Infinity
  for (const [id, spot] of Object.entries(world.biomes) as [BiomeId, { x: number; z: number }][]) {
    const away = Math.hypot(spot.x - x, spot.z - z)
    if (away >= gap) continue
    gap = away
    best = id
  }
  return best
}

export const regionMark = (id: BiomeId, { x, z }: { x: number; z: number }, { name, line }: { name: Text; line: Text }): Mark => ({ id: `biome:${id}`, kind: 'region', x, y: 0, z, icon: 'pin', name, line, rank: 0, tone: TONES[id], biome: id, reach: 60 })

export const isStand = (id: string, kind: Mark['kind']) => kind === 'project' && id.startsWith('stop:')

const WHOLE: Partial<Record<PanelRequest['kind'], PanelRequest['kind']>> = { project: 'projects', social: 'socials' }

export const wholeOf = ({ kind }: PanelRequest) => WHOLE[kind] ?? kind

const isProject = ({ request }: { request?: PanelRequest }) => request?.kind === 'project' || request?.kind === 'projects'

export function marksOf(world: WorldMap, places: PlaceBook | null, exits: readonly MapExit[]): Mark[] {
  const height = world.height ?? (() => 0)
  const at = (x: number, z: number, lift = 0) => ({ x, z, y: Math.max(0, height(x, z)) + lift, biome: biomeAt(world, x, z) })
  const portfolio = (point: MapPoint, id: string, rank: number): Mark => {
    const purple = isProject(point)
    return { id, ...at(point.x, point.z, 5), kind: purple ? 'project' : 'contact', icon: point.icon, name: point.label, line: point.line ?? null, rank, tone: purple ? '#a855f7' : HOME, request: point.request, reach: 11 }
  }
  const crests = CRESTS.map(({ line, top, wide, up, down, ...crest }, i): Mark => ({ ...crest, line, kind: 'crest', ...at(crest.x, crest.z), rank: i ? 1 : 0 }))
  const list = (places?.list ?? []).filter(({ id }) => !CRESTS.some(({ place }) => place === id))
  const spot = (place: PlaceData): Mark => ({ id: `place:${place.id}`, ...at(place.x, place.z, 3), kind: 'unknown', icon: 'question', name: place.name, line: place.line, rank: 6, tone: TONES[place.biome], biome: place.biome, place: place.id, reach: place.r })
  const door = ({ id, x, z, color, label }: MapExit): Mark => {
    const ramp = id.startsWith('ramp') || id === 'beach'
    return { id: `door:${id}`, ...at(x, z, ramp ? 2 : 24), kind: ramp ? 'ramp' : 'balloon', icon: ramp ? 'ramp' : 'balloon', name: label, line: null, rank: ramp ? 7 : 4, tone: ramp ? HOME : color, reach: 14, from: ramp ? 1.4 : undefined }
  }
  return [
    ...crests,
    ...(world.points ?? []).map((point) => ({ ...portfolio(point, `group:${point.id}`, isProject(point) ? 2 : 3), until: world.stops?.length ? CLOSE_UP : undefined })),
    ...(world.stops ?? []).map((point) => ({ ...portfolio(point, `stop:${point.id}`, 5), from: CLOSE_UP })),
    ...list.map(spot),
    ...exits.map(door)
  ]
}

export const kindOf = (mark: Mark, places: PlaceBook | null): Mark['kind'] => (mark.kind === 'unknown' && mark.place && places?.known(mark.place) ? 'found' : mark.kind)
