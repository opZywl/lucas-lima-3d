import type { World } from '../src/world/world.ts'
import { VIEWS, poseOf, stand, type Pose } from './carro.film.ts'

interface Taping {
  every?: number
  columns?: number
  rows?: number
  wide?: number
  pace?: number
  view?: string | Pose
  crop?: number
}

const world = () => (window as any).__world as World
const sheets: HTMLCanvasElement[] = []
const steps: number[] = []
const gaps: number[] = []
const cars: number[] = []
let stop: (() => void) | null = null

const middle = (list: number[], share: number) => {
  const sorted = [...list].sort((a, b) => a - b)
  return +(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0).toFixed(2)
}

export function tape({ every = 0.2, columns = 5, rows = 4, wide = 320, pace = 0, view, crop = 1 }: Taping = {}) {
  stop?.()
  sheets.length = steps.length = gaps.length = cars.length = 0
  const { engine, car } = world()
  const source = engine.ctx.renderer.domElement as HTMLCanvasElement
  const free = view ? stand(() => poseOf(view)) : () => {}
  const step = engine.step
  const update = car.update
  let owed = 0
  let clock = 0
  let next = 0
  let last = performance.now()
  let ink: CanvasRenderingContext2D | null = null
  let k = 0
  car.update = function (frame) {
    const from = performance.now()
    update.call(car, frame)
    cars.push(performance.now() - from)
  }
  engine.step = function (dt: number) {
    owed += dt
    if (pace && owed < 1 / pace - 0.004) return
    const now = performance.now()
    gaps.push(now - last)
    last = now
    const given = owed
    owed = 0
    step.call(engine, given)
    steps.push(performance.now() - now)
    clock += given
    if (clock < next) return
    next = clock + every
    const tall = Math.round((wide * source.height) / source.width)
    if (!ink) {
      const canvas = document.createElement('canvas')
      canvas.width = columns * wide
      canvas.height = rows * tall
      ink = canvas.getContext('2d')!
      ink.fillStyle = '#111'
      ink.fillRect(0, 0, canvas.width, canvas.height)
      sheets.push(canvas)
    }
    const x = (k % columns) * wide
    const y = Math.floor(k / columns) * tall
    const w = source.width * crop
    const h = source.height * crop
    ink.drawImage(source, (source.width - w) / 2, (source.height - h) * 0.55, w, h, x, y, wide, tall)
    const { speed, airborne, damage = 0 } = engine.ctx.car as any
    const label = `${clock.toFixed(1)}s ${(speed * 3.6).toFixed(0)}${airborne ? ' ar' : ''}${damage > 0.02 ? ` d${damage.toFixed(2)}` : ''}`
    ink.font = '12px monospace'
    ink.fillStyle = '#000'
    ink.fillRect(x, y, ink.measureText(label).width + 8, 16)
    ink.fillStyle = '#fff'
    ink.fillText(label, x + 4, y + 12)
    if (++k < columns * rows) return
    k = 0
    ink = null
  }
  stop = () => {
    engine.step = step
    car.update = update
    free()
    stop = null
  }
}

export function show(index = 0) {
  document.querySelectorAll('canvas[data-film]').forEach((node) => node.remove())
  const canvas = sheets[index]
  if (!canvas) return false
  canvas.dataset.film = '1'
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;object-fit:contain;background:#111;z-index:99999'
  document.body.append(canvas)
  return true
}

export const hide = () => document.querySelectorAll('canvas[data-film]').forEach((node) => node.remove())

export function end() {
  stop?.()
  const frames = gaps.slice(2)
  return {
    sheets: sheets.length,
    frames: frames.length,
    gap: { half: middle(frames, 0.5), most: middle(frames, 0.95), worst: middle(frames, 1) },
    step: { half: middle(steps, 0.5), most: middle(steps, 0.95), worst: middle(steps, 1) },
    car: { half: middle(cars, 0.5), most: middle(cars, 0.95), worst: middle(cars, 1) }
  }
}

export { VIEWS }
