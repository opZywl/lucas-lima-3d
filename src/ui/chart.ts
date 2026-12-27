import { again } from '../core/net'
import { dataUrl } from '../portfolio/data'
import type { PlaceBook } from '../progress/places'
import { HAVEN, RING } from '../shores/rules/current'
import type { BiomeId, PanelRequest, Text } from '../types'
import type { IconName } from './icons'

export interface MapPoint {
  id: string
  x: number
  z: number
  icon: IconName
  label: Text
  request?: PanelRequest
}

export interface MapExit {
  id: string
  x: number
  z: number
  color: string
  label: Text
}

export interface MapRoad {
  width: number
  surface: string
  points: readonly (readonly number[])[]
}

export interface WorldMap {
  size: number
  land: number
  image?: string
  roads?: readonly MapRoad[]
  biomes: Record<BiomeId, { x: number; z: number }>
  points?: readonly MapPoint[]
}

interface LayoutLike {
  size: number
  biomes: Record<BiomeId, { center: readonly number[] }>
  roads: Record<string, MapRoad>
}

const SEA = 170

export function worldFromLayout(layout: LayoutLike, points: readonly MapPoint[] = [], image = 'terrain/map_ink.webp'): WorldMap {
  const place = (id: BiomeId) => ({ x: layout.biomes[id].center[0], z: layout.biomes[id].center[2] })
  return {
    size: layout.size + SEA * 2,
    land: layout.size,
    image,
    roads: Object.values(layout.roads),
    biomes: { lucas: place('lucas'), natal: place('natal'), praia: place('praia'), serra: place('serra') },
    points
  }
}

export const biomeIcons: Record<BiomeId, IconName> = { lucas: 'brace', natal: 'tree', praia: 'sun', serra: 'peak' }

const PIXELS = 2048
const BLADES = 17

export const pennant = (color: string, size: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" stroke="#110f10" stroke-linejoin="round" stroke-linecap="round"><path d="M4 23V3" stroke-width="6"/><path d="M4 3l17 5.5L4 14z" fill="${color}" stroke-width="3.4"/><path d="M4 23V3" stroke="#fafafa" stroke-width="2.6"/></svg>`

function trace(context: CanvasRenderingContext2D, road: MapRoad, world: number, scale: number) {
  context.beginPath()
  road.points.forEach((point, index) => {
    const x = (point[0] + world / 2) * scale
    const y = (point[2] + world / 2) * scale
    if (index) context.lineTo(x, y)
    else context.moveTo(x, y)
  })
}

function sea(context: CanvasRenderingContext2D, world: number, scale: number) {
  const middle = (world / 2) * scale
  context.setLineDash([2 * scale, 10 * scale])
  context.strokeStyle = '#71717a'
  context.lineWidth = 2.6 * scale
  context.beginPath()
  context.arc(middle, middle, RING * scale, 0, Math.PI * 2)
  context.stroke()
  context.setLineDash([])
  const x = middle + HAVEN.x * scale
  const y = middle + HAVEN.z * scale
  context.fillStyle = context.strokeStyle = '#110f10'
  context.lineWidth = 3 * scale
  context.beginPath()
  context.arc(x, y, 66 * scale, 0, Math.PI * 2)
  context.fill()
  context.fillStyle = '#a1a1aa'
  for (let i = 0; i < BLADES; i++) {
    const at = (i / BLADES) * Math.PI * 2
    const long = (44 + ((i * 7) % 5) * 5) * scale
    context.beginPath()
    context.moveTo(x + Math.cos(at + 0.2) * 24 * scale, y + Math.sin(at + 0.2) * 24 * scale)
    context.quadraticCurveTo(x + Math.cos(at + 0.3) * long * 0.8, y + Math.sin(at + 0.3) * long * 0.8, x + Math.cos(at + 0.12) * long, y + Math.sin(at + 0.12) * long)
    context.quadraticCurveTo(x + Math.cos(at) * long * 0.7, y + Math.sin(at) * long * 0.7, x + Math.cos(at) * 24 * scale, y + Math.sin(at) * 24 * scale)
    context.closePath()
    context.fill()
    context.stroke()
  }
}

export class Chart {
  readonly canvas = document.createElement('canvas')
  readonly world: WorldMap
  readonly scale: number
  places: PlaceBook | null = null
  exits: readonly MapExit[] = []
  beacon: MapExit | null = null
  onReady: () => void = () => {}

  constructor(world: WorldMap, small: boolean) {
    this.world = world
    this.canvas.width = this.canvas.height = small ? PIXELS / 2 : PIXELS
    this.scale = this.canvas.width / world.size
    this.#paint(null)
    if (world.image) void this.#load(world.image)
  }

  setExits(exits: readonly MapExit[]) {
    this.exits = exits
    this.beacon = null
    this.onReady()
  }

  async #load(path: string) {
    try {
      const image = await again(async () => {
        const picture = new Image()
        picture.src = dataUrl(path)
        await picture.decode()
        return picture
      })
      this.#paint(image)
      this.onReady()
    } catch {
      console.warn('map picture unavailable', path)
    }
  }

  #paint(image: HTMLImageElement | null) {
    const { canvas, world, scale } = this
    const context = canvas.getContext('2d')!
    const size = canvas.width
    context.fillStyle = '#110f10'
    context.fillRect(0, 0, size, size)
    if (image) {
      context.imageSmoothingQuality = 'high'
      const pad = ((world.size - world.land) / 2) * scale
      context.drawImage(image, pad, pad, size - pad * 2, size - pad * 2)
    }
    context.lineCap = context.lineJoin = 'round'
    if (world.size > world.land) sea(context, world.size, scale)
    for (const road of world.roads ?? []) {
      const dirt = road.surface !== 'asphalt'
      trace(context, road, world.size, scale)
      context.setLineDash([])
      context.strokeStyle = '#110f10'
      context.lineWidth = Math.max(5, road.width * scale * 0.9)
      context.stroke()
      context.setLineDash(dirt ? [4 * scale, 5 * scale] : [])
      context.strokeStyle = dirt ? '#d4d4d8' : '#fafafa'
      context.lineWidth = Math.max(2, road.width * scale * (dirt ? 0.3 : 0.42))
      context.stroke()
    }
  }
}
