import type { World } from '../src/world/world.ts'

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))

export interface View {
  eye: number[]
  look: number[]
  fov?: number
}

export interface Shot {
  every?: number
  frames?: number
  columns?: number
  wide?: number
  view?: View | (() => View)
}

const world = () => (window as any).__world as World

const sheetOf = (columns: number, rows: number, wide: number, tall: number) => {
  const canvas = document.createElement('canvas')
  canvas.width = columns * wide
  canvas.height = rows * tall
  canvas.style.cssText = `position:fixed;inset:0;width:100vw;height:100vh;object-fit:contain;background:#111;z-index:99999`
  return canvas
}

const hold = (view: () => View | undefined) => {
  const { engine, rig } = world()
  const { camera } = engine.ctx
  const update = rig.update
  rig.update = function (this: typeof rig, ...given: Parameters<typeof update>) {
    const now = view()
    if (!now) return update.apply(rig, given)
    camera.position.set(now.eye[0], now.eye[1], now.eye[2])
    camera.up.set(0, 1, 0)
    camera.lookAt(now.look[0], now.look[1], now.look[2])
    camera.fov = now.fov ?? 45
    camera.updateProjectionMatrix()
  } as typeof update
  return () => {
    rig.update = update
  }
}

export async function film(start: () => void, { every = 0.08, frames = 12, columns = 4, wide = 480, view }: Shot = {}, act?: (seconds: number) => void) {
  const { engine } = world()
  const source = engine.ctx.renderer.domElement as HTMLCanvasElement
  const tall = Math.round((wide * source.height) / source.width)
  const rows = Math.ceil(frames / columns)
  const sheet = sheetOf(columns, rows, wide, tall)
  const ink = sheet.getContext('2d')!
  engine.ctx.renderer.setAnimationLoop(null)
  const free = hold(() => (typeof view === 'function' ? view() : view))
  start()
  const step = 1 / 60
  const gap = Math.max(1, Math.round(every / step))
  const spent: number[] = []
  let k = 0
  for (let i = 0; k < frames; i++) {
    act?.(i * step)
    const from = performance.now()
    engine.step(step)
    spent.push(performance.now() - from)
    if (i % gap === 0) {
      const x = (k % columns) * wide
      const y = Math.floor(k / columns) * tall
      ink.drawImage(source, x, y, wide, tall)
      ink.fillStyle = '#fff'
      ink.font = '16px monospace'
      ink.fillText(`${(i * step).toFixed(2)}s`, x + 8, y + 20)
      k++
    }
    await pause(0)
  }
  free()
  document.body.append(sheet)
  const sorted = [...spent].sort((a, b) => a - b)
  return { worst: Math.round(sorted.at(-1)! * 10) / 10, when: spent.indexOf(sorted.at(-1)!), next: Math.round(sorted.at(-2)! * 10) / 10, half: Math.round(sorted[sorted.length >> 1] * 10) / 10 }
}

export async function photos(views: (View & { run?: () => void })[], { columns = 3, wide = 640, settle = 20 } = {}) {
  const { engine } = world()
  const source = engine.ctx.renderer.domElement as HTMLCanvasElement
  const tall = Math.round((wide * source.height) / source.width)
  const sheet = sheetOf(columns, Math.ceil(views.length / columns), wide, tall)
  const ink = sheet.getContext('2d')!
  engine.ctx.renderer.setAnimationLoop(null)
  let now: View = views[0]
  const free = hold(() => now)
  for (const [k, view] of views.entries()) {
    view.run?.()
    now = view
    for (let i = 0; i < settle; i++) {
      if (i) await pause(4)
      engine.step(1 / 60)
    }
    ink.drawImage(source, (k % columns) * wide, Math.floor(k / columns) * tall, wide, tall)
    await pause(0)
  }
  free()
  document.body.append(sheet)
}

export const drive = (input: Record<string, unknown> | null) => {
  const vehicle = world().vehicle as any
  delete vehicle.setInput
  if (!input) return vehicle.setInput({ throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false })
  const own = vehicle.setInput.bind(vehicle)
  own(input)
  vehicle.setInput = () => own(input)
}

export const cut = () => document.querySelectorAll('body > canvas[style*="99999"]').forEach((node) => node.remove())

export const resume = () => {
  const { engine } = world()
  let last = performance.now()
  engine.ctx.renderer.setAnimationLoop(() => {
    const at = performance.now()
    engine.step(Math.min(0.05, (at - last) / 1000))
    last = at
  })
}

Object.assign(window, { __film: film, __photos: photos, __cut: cut, __resume: resume, __drive: drive })
