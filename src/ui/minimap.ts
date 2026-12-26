import type { PlaceBook, PlaceData } from '../progress/places'
import { TONES } from '../progress/tones'
import { BIOMES, type BiomeId } from '../types'
import { biomeIcons, type Chart, type MapExit } from './chart'
import { h } from './dom'
import { iconImage } from './icons'

const RANGE = 105

export class Minimap {
  readonly element: HTMLElement
  #canvas = h('canvas', { 'aria-hidden': 'true' })
  #context = this.#canvas.getContext('2d')!
  #chart: Chart | null = null
  #icons = new Map<BiomeId, HTMLImageElement>()
  #size = 0
  #x = NaN
  #z = NaN
  #yaw = NaN
  #age = 0
  #target: PlaceData | null = null
  #found = 0
  #beacon: MapExit | null = null

  constructor() {
    this.element = h('button', { type: 'button', class: 'minimap', tabindex: '-1' }, this.#canvas)
    for (const id of BIOMES) void iconImage(biomeIcons[id], { size: 48, stroke: 2.2 }).then((image) => this.#icons.set(id, image), () => {})
    new ResizeObserver(([entry]) => {
      const size = Math.round(entry.contentRect.width * Math.min(devicePixelRatio, 2))
      if (!size || size === this.#size) return
      this.#canvas.width = this.#canvas.height = this.#size = size
      this.#x = NaN
    }).observe(this.element)
  }

  setChart(chart: Chart) {
    this.#chart = chart
    this.#x = NaN
  }

  redraw() {
    this.#x = NaN
  }

  update(dt: number, x: number, z: number, yaw: number) {
    this.#age += dt
    if (!this.#chart || !this.#size || this.#age < 1 / 20) return
    const { places } = this.#chart
    const moved = !(Math.abs(x - this.#x) < 0.25 && Math.abs(z - this.#z) < 0.25 && Math.abs(yaw - this.#yaw) < 0.008)
    const { beacon } = this.#chart
    if (!moved && beacon === this.#beacon && (!places || (places.target === this.#target && places.found === this.#found))) return
    this.#beacon = beacon
    this.#target = places?.target ?? null
    this.#found = places?.found ?? 0
    this.#age = 0
    this.#x = x
    this.#z = z
    this.#yaw = yaw
    this.#draw(this.#chart, x, z, yaw)
  }

  #draw(chart: Chart, x: number, z: number, yaw: number) {
    const context = this.#context
    const size = this.#size
    const half = size / 2
    const zoom = half / RANGE
    const { world, canvas, scale } = chart
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.globalCompositeOperation = 'source-over'
    context.fillStyle = '#110f10'
    context.fillRect(0, 0, size, size)
    context.translate(half, half)
    context.rotate(yaw)
    const reach = RANGE * Math.SQRT2
    const left = (x - reach + world.size / 2) * scale
    const top = (z - reach + world.size / 2) * scale
    const side = reach * 2 * scale
    context.drawImage(canvas, left, top, side, side, -reach * zoom, -reach * zoom, reach * 2 * zoom, reach * 2 * zoom)
    for (const point of world.points ?? []) {
      const dx = (point.x - x) * zoom
      const dy = (point.z - z) * zoom
      if (dx * dx + dy * dy > half * half) continue
      const purple = point.request?.kind === 'project' || point.request?.kind === 'projects'
      context.beginPath()
      context.arc(dx, dy, size * 0.022, 0, Math.PI * 2)
      context.fillStyle = purple ? '#a855f7' : '#fafafa'
      context.fill()
      context.lineWidth = size * 0.01
      context.strokeStyle = '#110f10'
      context.stroke()
    }
    if (chart.places) this.#places(chart.places, x, z, yaw, zoom)
    this.#compass(x, z, yaw, half, size)
    this.#exits(chart.exits, x, z, yaw, zoom)
    if (this.#beacon) this.#way(this.#beacon, x, z, yaw)
    if (this.#target) this.#goal(this.#target, x, z, yaw)
    this.#car(size)
  }

  #places(places: PlaceBook, x: number, z: number, yaw: number, zoom: number) {
    const context = this.#context
    const size = this.#size
    const half = size / 2
    context.font = `700 ${Math.round(size * 0.075)}px 'Space Grotesk', sans-serif`
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    for (const place of places.list) {
      const dx = (place.x - x) * zoom
      const dy = (place.z - z) * zoom
      if (Math.hypot(dx, dy) > half * 0.94 || place === this.#target || places.known(place.id)) continue
      const cos = Math.cos(yaw)
      const sin = Math.sin(yaw)
      context.setTransform(1, 0, 0, 1, half + dx * cos - dy * sin, half + dx * sin + dy * cos)
      context.beginPath()
      context.arc(0, 0, size * 0.043, 0, Math.PI * 2)
      context.fillStyle = '#110f10'
      context.fill()
      context.fillStyle = '#fafafa'
      context.fillText('?', 0, size * 0.006)
    }
  }

  #exits(exits: readonly MapExit[], x: number, z: number, yaw: number, zoom: number) {
    const half = this.#size / 2
    const cos = Math.cos(yaw)
    const sin = Math.sin(yaw)
    for (const exit of exits) {
      const dx = (exit.x - x) * zoom
      const dy = (exit.z - z) * zoom
      if (dx * dx + dy * dy > (half * 0.92) ** 2) continue
      this.#pennant(half + dx * cos - dy * sin, half + dx * sin + dy * cos, exit.color, 1)
    }
  }

  #way(exit: MapExit, x: number, z: number, yaw: number) {
    const gap = Math.hypot(exit.x - x, exit.z - z)
    if (gap < RANGE * 0.92) return
    const context = this.#context
    const size = this.#size
    const half = size / 2
    const angle = Math.atan2(exit.z - z, exit.x - x) + yaw
    const px = half + Math.cos(angle) * half * 0.56
    const py = half + Math.sin(angle) * half * 0.56
    context.setTransform(1, 0, 0, 1, half, half)
    context.beginPath()
    context.moveTo(Math.cos(angle) * half * 0.2, Math.sin(angle) * half * 0.2)
    context.lineTo(Math.cos(angle) * half * 0.42, Math.sin(angle) * half * 0.42)
    context.setLineDash([size * 0.02, size * 0.03])
    context.lineCap = 'round'
    context.lineWidth = size * 0.014
    context.strokeStyle = exit.color
    context.stroke()
    context.setLineDash([])
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.font = `700 ${Math.round(size * 0.07)}px 'Space Grotesk', sans-serif`
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.lineJoin = 'round'
    context.lineWidth = size * 0.03
    context.strokeStyle = '#110f10'
    const text = `${Math.round(gap / 10) * 10} m`
    context.strokeText(text, px, py + size * 0.058)
    context.fillStyle = '#fafafa'
    context.fillText(text, px, py + size * 0.058)
    this.#pennant(px, py + size * 0.012, exit.color, 1.25)
  }

  #pennant(x: number, y: number, color: string, grow: number) {
    const context = this.#context
    const unit = this.#size * 0.056 * grow
    context.setTransform(1, 0, 0, 1, x, y)
    context.lineCap = context.lineJoin = 'round'
    context.strokeStyle = '#110f10'
    context.beginPath()
    context.moveTo(0, 0)
    context.lineTo(0, -unit * 1.8)
    context.lineWidth = unit * 0.62
    context.stroke()
    context.beginPath()
    context.moveTo(0, -unit * 1.8)
    context.lineTo(unit * 1.45, -unit * 1.3)
    context.lineTo(0, -unit * 0.8)
    context.closePath()
    context.lineWidth = unit * 0.42
    context.stroke()
    context.fillStyle = color
    context.fill()
    context.beginPath()
    context.moveTo(0, 0)
    context.lineTo(0, -unit * 1.8)
    context.lineWidth = unit * 0.26
    context.strokeStyle = '#fafafa'
    context.stroke()
  }

  #goal(place: PlaceData, x: number, z: number, yaw: number) {
    const context = this.#context
    const size = this.#size
    const half = size / 2
    const gap = Math.hypot(place.x - x, place.z - z)
    const rim = half - size * 0.075
    const reach = Math.min(rim, (gap / RANGE) * half)
    const angle = Math.atan2(place.z - z, place.x - x) + yaw
    const px = Math.cos(angle) * reach
    const py = Math.sin(angle) * reach
    context.setTransform(1, 0, 0, 1, half, half)
    context.beginPath()
    context.moveTo(px * 0.2, py * 0.2)
    context.lineTo(px * 0.86, py * 0.86)
    context.setLineDash([size * 0.02, size * 0.026])
    context.lineCap = 'round'
    context.lineWidth = size * 0.014
    context.strokeStyle = TONES[place.biome]
    context.stroke()
    context.setLineDash([])
    context.beginPath()
    context.arc(px, py, size * 0.046, 0, Math.PI * 2)
    context.fillStyle = TONES[place.biome]
    context.fill()
    context.lineWidth = size * 0.02
    context.strokeStyle = '#110f10'
    context.stroke()
    const text = gap < 950 ? `${Math.round(gap / 10) * 10} m` : `${(gap / 1000).toFixed(1)} km`
    context.font = `700 ${Math.round(size * 0.07)}px 'Space Grotesk', sans-serif`
    const wide = context.measureText(text).width / 2
    const spotX = Math.min(half * 0.72 - wide, Math.max(-half * 0.72 + wide, px * 0.66))
    const spotY = py * 0.66
    context.lineWidth = size * 0.026
    context.strokeText(text, spotX, spotY)
    context.fillStyle = '#fafafa'
    context.fillText(text, spotX, spotY)
  }

  #compass(x: number, z: number, yaw: number, half: number, size: number) {
    const context = this.#context
    const mark = size * 0.115
    const rim = half - mark * 0.72 - size * 0.022
    for (const id of BIOMES) {
      const place = this.#chart!.world.biomes[id]
      const dx = place.x - x
      const dz = place.z - z
      const icon = this.#icons.get(id)
      if (!icon || Math.hypot(dx, dz) < RANGE * 0.9) continue
      const angle = Math.atan2(dz, dx) + yaw
      context.setTransform(1, 0, 0, 1, half + Math.cos(angle) * rim, half + Math.sin(angle) * rim)
      context.beginPath()
      context.arc(0, 0, mark * 0.72, 0, Math.PI * 2)
      context.fillStyle = '#110f10'
      context.fill()
      context.drawImage(icon, -mark / 2, -mark / 2, mark, mark)
    }
  }

  #car(size: number) {
    const context = this.#context
    const unit = size * 0.052
    context.setTransform(1, 0, 0, 1, size / 2, size / 2)
    context.beginPath()
    context.moveTo(0, -unit * 1.25)
    context.lineTo(unit * 0.85, unit)
    context.lineTo(0, unit * 0.55)
    context.lineTo(-unit * 0.85, unit)
    context.closePath()
    context.lineJoin = 'round'
    context.lineWidth = size * 0.028
    context.strokeStyle = '#110f10'
    context.stroke()
    context.fillStyle = '#fff'
    context.fill()
  }
}
