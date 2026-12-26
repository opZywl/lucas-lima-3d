import { Regions } from '../src/world/regions'

const load = Regions.prototype.load
;(Regions.prototype as any).load = async function (this: any, ...rest: any[]) {
  const { CLEARINGS, LAWNS } = await import('../src/shores/rules/lawns')
  const pack = this.data.get('costa')
  if (pack && !pack.shored) {
    pack.shored = true
    pack.clear = [...(pack.clear ?? []), ...CLEARINGS]
    pack.mown = [...(pack.mown ?? []), ...LAWNS]
  }
  return (load as any).apply(this, rest)
}
await import('../src/main')
const page = window as any
const wait = (ms = 60) => new Promise((done) => setTimeout(done, ms))
while (!page.__open) await wait()
const world = page.__world
const { engine } = world
const spent: number[] = []
if (!world.shores) {
  const { Shores } = await import('../src/shores/shores')
  const start = performance.now()
  page.__long = []
  const watch = new PerformanceObserver((list) => page.__long.push(...list.getEntries().map((entry) => Math.round(entry.duration))))
  watch.observe({ type: 'longtask' })
  world.shores = await Shores.create(world)
  page.__made = Math.round(performance.now() - start)
  await engine.enter(world.shores.group)
  page.__entered = Math.round(performance.now() - start)
  world.parts.push(world.shores)
}
const update = world.shores.update.bind(world.shores)
world.shores.update = (frame: any) => {
  if (page.__cam) {
    const { camera } = engine.ctx
    const [x, y, z, a, b, c, fov = 42] = page.__cam
    camera.position.set(x, y, z)
    camera.fov = fov
    camera.lookAt(a, b, c)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  const t = performance.now()
  update(frame)
  spent.push(performance.now() - t)
  if (spent.length > 900) spent.splice(0, 300)
}
const raw = engine.step.bind(engine)
let held = false
engine.step = (dt: number) => {
  if (!held) raw(dt)
}

const sheet = document.createElement('canvas')
sheet.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:99999;display:none'
document.body.append(sheet)

interface Film {
  seconds: number
  frames: number
  cols?: number
  from?: number
  each?: (time: number) => void
  before?: () => void
  hide?: boolean
}

page.__film = async ({ seconds, frames, cols = 4, from = 0, each, before, hide = true }: Film) => {
  held = true
  const canvas = engine.ctx.renderer.domElement as HTMLCanvasElement
  const rows = Math.ceil(frames / cols)
  const w = Math.floor(innerWidth / cols)
  const h = Math.floor(innerHeight / rows)
  sheet.width = w * cols
  sheet.height = h * rows
  const pen = sheet.getContext('2d')!
  pen.fillStyle = '#111'
  pen.fillRect(0, 0, sheet.width, sheet.height)
  before?.()
  const total = Math.round(seconds * 60)
  let next = 0
  const notes: any[] = []
  for (let i = 0; i <= total; i++) {
    const time = i / 60
    each?.(time)
    const due = next < frames && time >= from + ((seconds - from) * next) / Math.max(1, frames - 1) - 1e-6
    engine.blind = !due
    raw(1 / 60)
    if (due) {
      const scale = Math.max(w / canvas.width, h / canvas.height)
      const sw = w / scale
      const sh = h / scale
      pen.drawImage(canvas, (canvas.width - sw) / 2, (canvas.height - sh) / 2, sw, sh, (next % cols) * w, Math.floor(next / cols) * h, w - 2, h - 2)
      pen.fillStyle = '#fff'
      pen.font = '13px sans-serif'
      pen.fillText(time.toFixed(2), (next % cols) * w + 6, Math.floor(next / cols) * h + 16)
      next++
      const { car } = engine.ctx
      notes.push(`${time.toFixed(1)}:${car.position.toArray().map((v: number) => v.toFixed(0)).join(',')}`)
      await wait(0)
    } else if (i % 20 === 0) await wait(0)
  }
  engine.blind = false
  held = false
  sheet.style.display = 'block'
  if (hide) (document.querySelector('#ui') as HTMLElement).style.display = 'none'
  return notes.join(' ')
}
page.__clear = () => {
  sheet.style.display = 'none'
  ;(document.querySelector('#ui') as HTMLElement).style.display = ''
}
page.__cost = () => {
  const list = [...spent].sort((a, b) => a - b)
  const { render } = engine.ctx.renderer.info
  return { ms50: +(list[list.length >> 1] ?? 0).toFixed(3), ms99: +(list[Math.floor(list.length * 0.99)] ?? 0).toFixed(3), made: page.__made, long: page.__long?.join(' '), entered: page.__entered, calls: render.drawCalls, tri: Math.round(render.triangles / 1000), own: world.shores.triangles, shown: world.shores.group.children[0]?.visible, shadow: world.shores.group.children[0]?.castShadow }
}
page.__put = (x: number, y: number, z: number, yaw = 0, afloat = false) => {
  page.__pilot = null
  world.vehicle.respawn({ x, y, z, yaw, afloat })
  world.rig.snap(engine.ctx.car)
}
const give = world.vehicle.setInput.bind(world.vehicle)
world.vehicle.setInput = (input: any) => give(page.__pilot ? { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, ...page.__pilot() } : input)
page.__route = (points: [number, number][], options: { boost?: boolean; reach?: number; hold?: number } = {}) => {
  const { boost = false, reach = 7, hold = 1 } = options
  let at = 0
  page.__pilot = () => {
    const { position: p, forward: f } = engine.ctx.car
    while (at < points.length && Math.hypot(points[at][0] - p.x, points[at][1] - p.z) < reach) at++
    if (at >= points.length) return { throttle: 0, brake: 0 }
    const yaw = Math.atan2(-(points[at][0] - p.x), -(points[at][1] - p.z)) - Math.atan2(-f.x, -f.z)
    const turn = Math.atan2(Math.sin(yaw), Math.cos(yaw))
    return { throttle: hold * (Math.abs(turn) > 1.2 ? 0.5 : 1), steer: Math.max(-1, Math.min(1, -turn * 2.4)), boost }
  }
}
page.__lap = (boost = false) => {
  const { ARCH, PAIRS } = page.__play
  const line = [ARCH, ...PAIRS, ARCH].flatMap((gate: any) => [[gate.x - gate.dx * 5, gate.z - gate.dz * 5], [gate.x + gate.dx * 5, gate.z + gate.dz * 5]])
  page.__route(line as any, { boost, reach: 5 })
}
page.__play = await import('../src/shores/rules/play')
page.__shores = world.shores
