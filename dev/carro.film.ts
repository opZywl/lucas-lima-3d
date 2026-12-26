import { Vector3 } from 'three/webgpu'
import { tempo } from '../src/core/tempo.ts'
import type { BiomeId } from '../src/types.ts'
import type { World } from '../src/world/world.ts'

type Triple = [number, number, number]

export interface Pose {
  eye: Triple
  look: Triple
  fov?: number
  loose?: boolean
}

export interface Take {
  at?: { x: number; z: number; yaw?: number; y?: number; speed?: number }
  view?: string | Pose
  seconds?: number
  every?: number
  warm?: number
  begin?(world: World): void
  drive?(t: number, world: World): Record<string, unknown>
}

export const VIEWS: Record<string, Pose> = {
  rear34: { eye: [-3.9, 2.5, 6.2], look: [0, 1.1, 0], fov: 27 },
  chase: { eye: [0, 2.6, 7.6], look: [0, 1.2, 0], fov: 30 },
  front34: { eye: [-4.4, 1.7, -5.6], look: [0, 1.12, 0], fov: 29 },
  right34: { eye: [4.8, 1.7, -5], look: [0, 1.12, 0], fov: 29 },
  front: { eye: [0, 1.4, -8], look: [0, 1.15, 0], fov: 22 },
  side: { eye: [-9, 1.5, 0.05], look: [0, 1.2, 0], fov: 23 },
  sider: { eye: [9, 1.5, 0.05], look: [0, 1.2, 0], fov: 23 },
  top34: { eye: [4.2, 5, 4.6], look: [0, 1, 0], fov: 30 },
  low: { eye: [-3, 0.5, -4.6], look: [0, 1, -0.2], fov: 34 },
  nose: { eye: [-1.5, 1.4, -3.9], look: [0, 1, -1.4], fov: 34 },
  tail: { eye: [-1.4, 1.5, 3.9], look: [0, 1, 1.4], fov: 34 },
  wheel: { eye: [-2.6, 0.8, -2.2], look: [-0.8, 0.55, -1.3], fov: 30 },
  driver: { eye: [-0.36, 1.66, 0.2], look: [-0.25, 1.25, -1.6], fov: 74 },
  inside: { eye: [0.62, 1.72, 0.45], look: [-0.3, 1.25, -0.35], fov: 68 },
  cab: { eye: [-1.5, 1.9, -3.4], look: [-0.15, 1.52, 0], fov: 30 },
  pane: { eye: [-4.2, 1.85, -0.2], look: [0, 1.5, 0.1], fov: 26 },
  flag: { eye: [-3.6, 2.9, 3.2], look: [-0.6, 2.5, 1.6], fov: 34 },
  face: { eye: [-0.95, 1.86, -2.9], look: [-0.3, 1.62, 0], fov: 22 },
  back: { eye: [0.4, 2.7, 4.6], look: [-0.1, 1.5, 0], fov: 30 },
  far: { eye: [-9, 7, 26], look: [0, 1, 0], fov: 30 },
  away: { eye: [-20, 16, 60], look: [0, 1, 0], fov: 30 }
}

const pause = (ms = 0) => new Promise((done) => setTimeout(done, ms))
export const world = () => (window as any).__world as World
const eye = new Vector3()
const look = new Vector3()

export const poseOf = (view: string | Pose) => (typeof view === 'string' ? VIEWS[view] : view)

export const stand = (now: () => Pose | undefined) => {
  const { engine, rig } = world()
  const { camera, car } = engine.ctx
  const update = rig.update
  rig.update = function (this: typeof rig, ...given: Parameters<typeof update>) {
    const pose = now()
    if (!pose) return update.apply(rig, given)
    const { forward, position } = car
    const flat = Math.hypot(forward.x, forward.z) || 1
    const place = (out: Vector3, [x, y, z]: Triple) => (pose.loose ? out.set(x, y, z) : out.set(position.x + (-forward.z * x - forward.x * z) / flat, position.y + y, position.z + (forward.x * x - forward.z * z) / flat))
    place(eye, pose.eye)
    place(look, pose.look)
    camera.position.copy(eye)
    camera.up.set(0, 1, 0)
    camera.lookAt(look)
    camera.fov = pose.fov ?? 45
    camera.updateProjectionMatrix()
  } as typeof update
  return () => void (rig.update = update)
}

const sheet = (count: number, columns: number, wide: number) => {
  document.querySelectorAll('canvas[data-film]').forEach((node) => node.remove())
  const source = world().engine.ctx.renderer.domElement as HTMLCanvasElement
  const tall = Math.round((wide * source.height) / source.width)
  const canvas = document.createElement('canvas')
  canvas.dataset.film = '1'
  canvas.width = columns * wide
  canvas.height = Math.ceil(count / columns) * tall
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;object-fit:contain;background:#111;z-index:99999'
  const ink = canvas.getContext('2d')!
  let k = 0
  return {
    show: () => document.body.append(canvas),
    add(label: string) {
      const x = (k % columns) * wide
      const y = Math.floor(k / columns) * tall
      ink.drawImage(source, x, y, wide, tall)
      ink.font = '14px monospace'
      ink.fillStyle = '#000'
      ink.fillRect(x, y, ink.measureText(label).width + 12, 20)
      ink.fillStyle = '#fff'
      ink.fillText(label, x + 6, y + 14)
      k++
    }
  }
}

export async function park(at: BiomeId | Take['at'], biome?: BiomeId) {
  const { engine, regions, vehicle, rig, physics, spawn } = world()
  const id = typeof at === 'string' ? at : biome
  if (id) await Promise.all([regions.load(id), engine.sky.load(id)])
  const spot = typeof at === 'string' ? spawn.call(world(), at) : { yaw: 0, ...at! }
  vehicle.respawn(spot)
  physics.update(1 / 60)
  engine.climate.settle(spot.x, spot.z)
  rig.snap(engine.ctx.car)
}

export type Step = string | [string, (() => unknown)?, number?]

export async function photos(steps: Step[], { columns = 3, wide = 640, settle = 14, show = true } = {}) {
  const { engine } = world()
  engine.ctx.renderer.setAnimationLoop(null)
  engine.ratio = 1
  const page = sheet(steps.filter((step) => step[0][0] !== '@').length, columns, wide)
  let now: Pose | undefined
  const free = stand(() => now)
  for (const step of steps) {
    const [name, act, wait = settle] = typeof step === 'string' ? [step] : step
    if (name[0] === '@') {
      await park(name.slice(1) as BiomeId)
      await act?.()
      for (let i = 0; i < 20; i++) {
        await pause(1)
        engine.step(1 / 60)
      }
      continue
    }
    now = poseOf(name.split(' ')[0])
    await act?.()
    for (let i = 0; i < wait; i++) {
      await pause(1)
      engine.step(1 / 60)
    }
    page.add(name)
  }
  free()
  if (show) page.show()
}

export async function film(take: string | Take, { columns = 4, wide = 480, show = true } = {}) {
  const { at, view, seconds = 1, every = 0.1, warm = 0.4, begin, drive } = typeof take === 'string' ? scenes[take] : take
  const { engine, vehicle, rig, input } = world()
  engine.ratio = 1
  const { car, renderer, camera } = engine.ctx
  renderer.setAnimationLoop(null)
  tempo.clear()
  if (at) {
    vehicle.respawn({ yaw: 0, ...at })
    rig.snap(car)
  }
  const free = stand(() => (view ? poseOf(view) : undefined))
  const update = input.update
  let t = -warm
  input.update = () => {
    const wanted = t < 0 ? (at?.speed ? { throttle: 1 } : {}) : (drive?.(t, world()) ?? {})
    Object.assign(input, { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, hop: 0, lift: [0, 0, 0, 0], lookX: 0, lookY: 0, zoom: 1 }, wanted)
  }
  const frames = Math.ceil(seconds / every)
  const page = sheet(frames, columns, wide)
  const spent: number[] = []
  let k = 0
  let begun = false
  while (k < frames) {
    if (t >= 0 && !begun) {
      begun = true
      begin?.(world())
    }
    const from = performance.now()
    engine.step(tempo.step(1 / 60))
    spent.push(performance.now() - from)
    if (t >= k * every) {
      page.add(`${t.toFixed(2)}s ${(car.speed * 3.6).toFixed(0)}`)
      k++
    }
    t += 1 / 60
    await pause()
  }
  input.update = update
  free()
  if (show) page.show()
  spent.sort((a, b) => a - b)
  return { half: +spent[spent.length >> 1].toFixed(1), worst: +spent.at(-1)!.toFixed(1), eye: camera.position.toArray().map((value) => +value.toFixed(1)) }
}

export const grime = (mud = 0, sand = 0, snow = 0, damp = 0) => () => world().car.dirt.set({ mud, sand, snow, damp })
export const colour = (main: string, trim: string, pattern: string) => () => world().car.paint(main, trim, pattern)

export const harm = (amount: number, hits: Triple[] = []) => () => {
  const { car, events } = world().engine.ctx
  Object.defineProperty(car, 'damage', { configurable: true, get: () => amount, set: () => {} })
  if (!amount) events.emit('repaired')
  for (const [x, y, z] of hits) events.emit('crash', { force: 0.9, speed: 20, position: new Vector3(x, y, z).applyQuaternion(car.quaternion).add(car.position) })
}

export const crude = (on: boolean) => () => {
  const { events, quality } = world().engine.ctx
  events.emit('quality', { quality: on ? { ...quality, tier: 'low' } : quality })
}

export const hat = (id: string) => () => (world() as any).progress?.hats?.wear(id, true)

export const burst = (on: boolean) => async () => {
  const { car, engine } = world()
  const { car: state } = engine.ctx
  for (const { mesh } of car.pieces()) {
    if (!on) {
      mesh.removeFromParent()
      continue
    }
    mesh.position.sub(state.position).multiplyScalar(1.7).add(state.position)
    mesh.position.y += 0.4
    await engine.enter(mesh)
  }
  car.group.scale.setScalar(on ? 0.001 : 1)
}

const shore = async () => {
  await park('praia')
  const { ground, car } = world().engine.ctx
  const { x, z } = car.position
  let best = { far: 1e9, x: 0, z: 0, dx: 0, dz: 1 }
  for (let turn = 0; turn < 72; turn++) {
    const dx = Math.sin((turn * Math.PI) / 36)
    const dz = Math.cos((turn * Math.PI) / 36)
    for (let far = 4; far < 220 && far < best.far; far += 2) {
      if (ground.height(x + dx * far, z + dz * far) > -0.35) continue
      best = { far, x: x + dx * far, z: z + dz * far, dx, dz }
      break
    }
  }
  return best
}

export async function wade(view: string | Pose = 'front34') {
  const { x, z, dx, dz, far } = await shore()
  const run = 15
  const seen = await film({
    at: { x: x - dx * run, z: z - dz * run, yaw: Math.atan2(-dx, -dz), speed: 9 },
    view,
    seconds: 4.8,
    every: 0.4,
    begin: grime(1, 0, 0),
    drive: (t) => (t < 1.5 ? { throttle: 0.7 } : t < 2.6 ? { brake: 1 } : { throttle: -1 })
  })
  const { car, engine } = world()
  return { ...seen, far, wet: engine.ctx.car.submerged, mud: +car.dirt.mud.toFixed(2), damp: +car.dirt.damp.toFixed(2) }
}

export const sight = (view: string) => () => {
  const { rig, engine } = world()
  rig.view = view as typeof rig.view
  rig.snap(engine.ctx.car)
}

const flat = { x: 0, z: 44, yaw: 0 }

export const scenes: Record<string, Take> = {
  hop: { at: { ...flat, speed: 10 }, view: 'side', seconds: 1.2, drive: (t) => ({ throttle: 0.5, hop: t < 0.12 ? 1 : 0 }) },
  dash: { at: flat, view: 'side', seconds: 1.6, every: 0.134, drive: (t) => (t < 0.9 ? { throttle: 1, boost: true } : { handbrake: 1 }) },
  drift: { at: { ...flat, speed: 20 }, view: 'chase', seconds: 1.8, every: 0.15, drive: (t) => ({ throttle: 1, steer: t < 1.1 ? 1 : -1, handbrake: t < 0.9 ? 1 : 0 }) },
  drop: { at: { ...flat, y: 20 }, view: 'front34', seconds: 1.8, every: 0.15, warm: 0, drive: () => ({}) },
  fly: { at: { ...flat, y: 34 }, view: 'cab', seconds: 1.8, every: 0.15, warm: 0, drive: () => ({}) },
  bend: { at: { ...flat, z: 60, speed: 12 }, view: 'cab', seconds: 1.8, every: 0.15, drive: (t) => ({ throttle: 0.7, steer: t < 0.9 ? 1 : -1 }) },
  cargo: { at: flat, view: { eye: [3.2, 3.8, 4.3], look: [0, 2.05, 0.2], fov: 31 }, seconds: 1.2, begin: (w) => w.car.load('natal'), drive: () => ({}) },
  lowrider: { at: flat, view: 'front34', seconds: 1.8, every: 0.15, drive: (t) => ({ lift: t < 0.6 ? [1, 1, 0, 0] : t < 1.2 ? [1, 0, 1, 0] : [1, 1, 1, 1] }) },
  crash: { at: { x: 0, z: 30, yaw: 0, speed: 26 }, view: 'front34', seconds: 1.6, every: 0.134, drive: () => ({ throttle: 1, boost: true }) },
  wreck: {
    at: flat,
    view: { eye: [7, 5, 9], look: [0, 1.6, 0], fov: 42 },
    seconds: 4.8,
    every: 0.3,
    begin: (w) => {
      for (let i = 0; i < 4; i++) w.physics.blast(w.engine.ctx.car.position.clone().add(new Vector3(0.6, -0.4, 0.8)), 7, 14)
    }
  }
}

export async function cost(rounds = 40) {
  const w = world()
  const { engine } = w
  const { renderer } = engine.ctx
  renderer.setAnimationLoop(null)
  const rows: { calls: number; triangles: number }[][] = [[], []]
  for (let i = 0; i < 16; i++) {
    const seen = i % 2
    w.car.group.scale.setScalar(seen ? 1 : 0.001)
    await pause(4)
    engine.step(1 / 60)
    const { drawCalls: calls, triangles } = renderer.info.render
    if (i > 3) rows[seen].push({ calls, triangles })
  }
  const middle = (list: { calls: number; triangles: number }[]) => [...list].sort((a, b) => a.calls - b.calls)[list.length >> 1]
  const off = middle(rows[0])
  const on = middle(rows[1])
  const spent: number[] = []
  const update = w.car.update.bind(w.car)
  const frame = { dt: 1 / 60, time: performance.now() / 1000 }
  for (let i = 0; i < rounds; i++) {
    const from = performance.now()
    for (let n = 0; n < 20; n++) {
      frame.time += frame.dt
      update(frame)
    }
    spent.push((performance.now() - from) / 20)
  }
  spent.sort((a, b) => a - b)
  return { draws: on.calls - off.calls, triangles: on.triangles - off.triangles, scene: on, update: +spent[spent.length >> 1].toFixed(3) }
}
