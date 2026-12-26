import { dataUrl } from '../portfolio/data'
import type { PlaceBook } from '../progress/places'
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

export interface MapRoad {
  width: number
  surface: string
  points: readonly (readonly number[])[]
}

export interface WorldMap {
  size: number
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

export function worldFromLayout(layout: LayoutLike, points: readonly MapPoint[] = [], image = 'terrain/map_ink.webp'): WorldMap {
  const place = (id: BiomeId) => ({ x: layout.biomes[id].center[0], z: layout.biomes[id].center[2] })
  return {
    size: layout.size,
    image,
    roads: Object.values(layout.roads),
    biomes: { lucas: place('lucas'), natal: place('natal'), praia: place('praia'), serra: place('serra') },
    points
  }
}

export const biomeIcons: Record<BiomeId, IconName> = { lucas: 'brace', natal: 'tree', praia: 'sun', serra: 'peak' }

const PIXELS = 2048

function trace(context: CanvasRenderingContext2D, road: MapRoad, world: number, scale: number) {
  context.beginPath()
  road.points.forEach((point, index) => {
    const x = (point[0] + world / 2) * scale
    const y = (point[2] + world / 2) * scale
    if (index) context.lineTo(x, y)
    else context.moveTo(x, y)
  })
}

export class Chart {
  readonly canvas = document.createElement('canvas')
  readonly world: WorldMap
  readonly scale: number
  places: PlaceBook | null = null
  onReady: () => void = () => {}

  constructor(world: WorldMap, small: boolean) {
    this.world = world
    this.canvas.width = this.canvas.height = small ? PIXELS / 2 : PIXELS
    this.scale = this.canvas.width / world.size
    this.#paint(null)
    if (world.image) void this.#load(world.image)
  }

  async #load(path: string) {
    try {
      const image = new Image()
      image.src = dataUrl(path)
      await image.decode()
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
      context.drawImage(image, 0, 0, size, size)
    }
    context.lineCap = context.lineJoin = 'round'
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
