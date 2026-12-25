import { dataUrl } from '../portfolio/data'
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

export function worldFromLayout(layout: LayoutLike, points: readonly MapPoint[] = [], image = 'terrain/map.webp'): WorldMap {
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

const INK = [17, 15, 16]

function calm(context: CanvasRenderingContext2D, size: number) {
  const picture = context.getImageData(0, 0, size, size)
  const { data } = picture
  const middle = size / 2
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const water = Math.min(1, Math.max(0, (Math.min(g, b) - r - 14) / 26))
    const gray = r * 0.3 + g * 0.59 + b * 0.11
    const land = 0.8
    const depth = Math.max(0, (g + b) / 2 - 104)
    const pixel = i / 4
    const away = Math.hypot((pixel % size) - middle, Math.floor(pixel / size) - middle) / size
    const edge = Math.min(1, Math.max(0, (away - 0.455) / 0.06))
    const kept = 1 - edge * edge * (3 - 2 * edge)
    data[i] = INK[0] + ((gray + (r - gray) * 0.62) * land * (1 - water) + (INK[0] + depth * 0.24) * water - INK[0]) * kept
    data[i + 1] = INK[1] + ((gray + (g - gray) * 0.62) * land * (1 - water) + (INK[1] + depth * 0.36) * water - INK[1]) * kept
    data[i + 2] = INK[2] + ((gray + (b - gray) * 0.62) * land * (1 - water) + (INK[2] + depth * 0.4) * water - INK[2]) * kept
  }
  context.putImageData(picture, 0, 0)
}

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
      const small = document.createElement('canvas')
      small.width = small.height = Math.min(1024, image.naturalWidth)
      const inner = small.getContext('2d', { willReadFrequently: true })!
      inner.drawImage(image, 0, 0, small.width, small.height)
      calm(inner, small.width)
      context.imageSmoothingQuality = 'high'
      context.drawImage(small, 0, 0, size, size)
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
