import { BIOMES, type BiomeId } from '../types'
import { biomeIcons, type Chart } from './chart'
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
    if (!this.#chart || !this.#size || this.#age < 1 / 30) return
    const moved = !(Math.abs(x - this.#x) < 0.25 && Math.abs(z - this.#z) < 0.25 && Math.abs(yaw - this.#yaw) < 0.008)
    if (!moved) return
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
    this.#compass(x, z, yaw, half, size)
    this.#car(size)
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
