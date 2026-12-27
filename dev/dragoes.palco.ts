import type { World } from '../src/world/world.ts'

const world = () => (window as any).__world as World
const wrap = (a: number) => a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI))
const sheets: HTMLCanvasElement[] = []
const steps: number[] = []
const soars: number[] = []
const calls: number[] = []
const tris: number[] = []
let stop: (() => void) | null = null
let view: ((camera: any, car: any, dt: number) => void) | null = null
let hooked = false

export const clean = () => {
  const ui = document.querySelector('#ui') as HTMLElement
  if (ui) ui.style.display = 'none'
}

const hook = () => {
  if (hooked) return
  hooked = true
  const { rig } = world()
  const update = rig.update.bind(rig)
  rig.update = (frame: any, car: any) => {
    update(frame, car)
    if (view) {
      view((rig as any).camera ?? world().engine.ctx.camera, car, frame.dt)
      world().engine.ctx.camera.updateMatrixWorld()
    }
  }
}

export function look(own: typeof view) {
  hook()
  view = own
}

export function stand(x: number, z: number, yaw: number, up = 0.8, afloat = false) {
  const w = world()
  const { ground, car } = w.engine.ctx
  w.vehicle.respawn({ x, y: afloat ? 0.6 : ground.height(x, z) + up, z, yaw })
  w.rig.snap(car)
}

export function drive(road: string, { speed = 15, from = 0, back = false }: { speed?: number; from?: number; back?: boolean } = {}) {
  const w = world()
  const all = (w.engine.layout.roads as any)[road].points as number[][]
  const points = back ? [...all].reverse() : all
  const at = Math.round(from * (points.length - 1))
  const [x, y, z] = points[at]
  const [nx, , nz] = points[at + 2]
  w.vehicle.respawn({ x, y: y + 0.8, z, yaw: Math.atan2(x - nx, z - nz) })
  w.rig.snap(w.engine.ctx.car)
  route(points, at, speed)
}

export function route(points: number[][], at = 0, speed = 15) {
  const { vehicle, engine } = world()
  const own = (vehicle as any).steering ?? ((vehicle as any).steering = vehicle.setInput.bind(vehicle))
  let index = at
  vehicle.setInput = () => {
    const { car } = engine.ctx
    const { position, forward } = car
    while (index < points.length - 1 && Math.hypot(points[index][0] - position.x, points[index][2] - position.z) < 5 + Math.abs(car.speed) * 0.45) index++
    const [x, , z] = points[index]
    const want = Math.atan2(position.x - x, position.z - z)
    const off = wrap(want - Math.atan2(-forward.x, -forward.z))
    const gap = speed - car.speed
    own({ throttle: gap > 0 ? Math.min(1, gap * 0.5) : 0, brake: gap < -3 ? 0.4 : 0, steer: Math.max(-1, Math.min(1, -off * 2.2)), handbrake: 0, boost: false } as any)
  }
}

export function free() {
  const { vehicle } = world()
  if ((vehicle as any).steering) vehicle.setInput = (vehicle as any).steering
}

export function tape({ every = 0.4, columns = 5, rows = 4, wide = 384, crop = 1 } = {}) {
  stop?.()
  sheets.length = steps.length = soars.length = calls.length = tris.length = 0
  const w = world()
  const { engine } = w
  const source = engine.ctx.renderer.domElement as HTMLCanvasElement
  const step = engine.step
  const wings = w.wings!
  const update = wings.update
  let clock = 0
  let next = 0
  let ink: CanvasRenderingContext2D | null = null
  let k = 0
  wings.update = function (frame) {
    const from = performance.now()
    update.call(wings, frame)
    soars.push(performance.now() - from)
  }
  engine.step = function (dt: number) {
    const now = performance.now()
    step.call(engine, dt)
    steps.push(performance.now() - now)
    const info = engine.ctx.renderer.info.render as any
    calls.push(info.drawCalls)
    tris.push(info.triangles / 1000)
    clock += dt
    if (clock < next || k >= columns * rows) return
    next = clock + every
    const tall = Math.round((wide * source.height) / source.width)
    if (!ink) {
      const canvas = document.createElement('canvas')
      canvas.width = columns * wide
      canvas.height = rows * tall
      ink = canvas.getContext('2d')!
      sheets.push(canvas)
    }
    const x = (k % columns) * wide
    const y = Math.floor(k / columns) * tall
    const sw = source.width * crop
    const sh = source.height * crop
    ink.drawImage(source, (source.width - sw) / 2, (source.height - sh) / 2, sw, sh, x, y, wide, tall)
    k++
  }
  stop = () => {
    engine.step = step
    wings.update = update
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

const middle = (list: number[], share: number) => {
  const sorted = [...list].sort((a, b) => a - b)
  return +(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0).toFixed(2)
}

export function end() {
  stop?.()
  const row = (list: number[]) => [middle(list, 0.5), middle(list, 0.95), middle(list, 1)]
  return { frames: steps.length, step: row(steps), wings: row(soars), calls: row(calls), tris: row(tris) }
}

export function acts() {
  const beasts = world().wings!.beasts as any
  return { trio: beasts.trio.riders.map((r: any) => [r.act, +r.clock.toFixed(1), [...r.body.flyer.spot].map((v: number) => Math.round(v))]), breu: beasts.breu && [beasts.breu.act, +beasts.breu.clock.toFixed(1), [...beasts.breu.flyer.spot].map((v: number) => Math.round(v))] }
}

Object.assign(window, { __palco: { clean, look, stand, drive, route, free, tape, show, hide, end, acts } })
