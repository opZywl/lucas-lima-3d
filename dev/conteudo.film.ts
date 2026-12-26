import '../src/main.ts'
import { InstancedMesh, Vector3, type PerspectiveCamera } from 'three/webgpu'
import type { World } from '../src/world/world.ts'

interface Scene {
  name?: string
  eye?: [number, number, number]
  at?: [number, number, number]
  fov?: number
  car?: [number, number, number, number?, number?]
  drive?: { throttle?: number; brake?: number; steer?: number; handbrake?: number; boost?: boolean }
  lead?: number
  span?: number
  frames?: number
  fps?: number
  act?: string
  when?: number
  look?: [number, number, number]
  gap?: number
  rise?: number
  from?: number
}

const world = () => (window as any).__world as World
const rest = () => new Promise<void>((done) => setTimeout(done, 0))
let sheet: HTMLCanvasElement | null = null

function studio(wide: number, high: number) {
  const { engine, pace } = world()
  const { renderer, camera } = engine.ctx
  renderer.setAnimationLoop(null)
  pace.enabled = false
  renderer.setPixelRatio(1)
  renderer.setSize(wide, high, false)
  const lens = camera as PerspectiveCamera
  lens.aspect = wide / high
  lens.updateProjectionMatrix()
  document.querySelector<HTMLElement>('#ui')!.style.display = 'none'
}

let pen: CanvasRenderingContext2D | null = null
let row = 0

function board(columns: number, rows: number, wide: number, high: number) {
  sheet?.remove()
  sheet = document.createElement('canvas')
  sheet.className = 'film'
  sheet.width = columns * wide
  sheet.height = rows * high
  pen = sheet.getContext('2d')!
  row = 0
}

function seat([x, y, z]: [number, number, number], gap: number, rise: number, from = 0): [number, number, number] {
  const { physics, engine } = world()
  let best: [number, number, number] = [x + gap, y + rise, z]
  let score = -1
  for (let i = 0; i < 16; i++) {
    const turn = (from * Math.PI) / 180 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8)
    const eye = { x: x + Math.sin(turn) * gap, y: y + rise, z: z + Math.cos(turn) * gap }
    eye.y = Math.max(eye.y, engine.ctx.ground.height(eye.x, eye.z) + 0.9)
    const run = Math.hypot(eye.x - x, eye.y - y, eye.z - z)
    const way = { x: (eye.x - x) / run, y: (eye.y - y) / run, z: (eye.z - z) / run }
    const start = { x: x + way.x * 1.2, y: y + way.y * 1.2, z: z + way.z * 1.2 }
    const hit = physics.raycast(start, way, run - 1.2, 'camera')
    const free = hit ? hit.distance : run
    const merit = free / run - i * 0.02
    if (merit > score) {
      score = merit
      best = [eye.x, eye.y, eye.z]
    }
    if (!hit && i < 3) break
  }
  return best
}

async function shoot(scene: Scene, wide: number, high: number, columns: number) {
  const { fov = 45, car, drive, lead = 1, span = 3, frames = columns, fps = 60, act, when = 0, name = '', look, gap = 8, rise = 1.5, from } = scene
  const own = world()
  const { engine, rig, vehicle } = own
  const { camera, renderer } = engine.ctx
  if (car) {
    const [x, z, yaw, speed = 0, y] = car
    vehicle.respawn({ x, z, y, yaw: (yaw * Math.PI) / 180, speed })
    engine.climate.settle(x, z)
    own.physics.update(1 / 60)
    rig.snap(engine.ctx.car)
  }
  const eye = look ? seat(look, gap, rise, from) : scene.eye
  const at = look ?? scene.at
  if (eye && at) {
    const from = new Vector3(...eye)
    const to = new Vector3(...at)
    ;(rig as any).update = () => {
      camera.position.copy(from)
      camera.up.set(0, 1, 0)
      camera.lookAt(to)
      ;(camera as PerspectiveCamera).fov = fov
      camera.updateProjectionMatrix()
    }
  } else delete (rig as any).update
  delete (vehicle as any).setInput
  const set = vehicle.setInput.bind(vehicle)
  ;(vehicle as any).setInput = () => set({ throttle: 0, brake: 0, steer: 0, handbrake: drive ? 0 : 1, boost: false, ...drive })
  const skip = Math.round(lead * fps)
  const every = Math.max(1, Math.round((span * fps) / frames))
  let count = 0
  let spent = 0
  const total = skip + every * (frames - 1)
  const deed = act ? skip + Math.round(when * fps) : -1
  for (let i = 0; i <= total; i++) {
    if (i === deed) new Function('w', 'e', act!)(own, engine.ctx.events)
    const start = performance.now()
    engine.step(1 / fps)
    spent += performance.now() - start
    if (i >= skip && (i - skip) % every === 0) {
      const x = (count % columns) * wide
      const y = (row + Math.floor(count / columns)) * high
      pen!.drawImage(renderer.domElement, 0, 0, wide, high, x, y, wide, high)
      pen!.fillStyle = '#000a'
      pen!.fillRect(x, y, count ? 44 : 130, 16)
      pen!.fillStyle = '#fff'
      pen!.font = '11px monospace'
      pen!.fillText(`${((i - skip) / fps).toFixed(2)}${count ? '' : ` ${name}`}`, x + 4, y + 12)
      count++
    }
    if (i % 6 === 0) await rest()
  }
  row += Math.ceil(frames / columns)
  const { drawCalls, triangles } = renderer.info.render
  delete (vehicle as any).setInput
  return `${name}: ${(spent / (total + 1)).toFixed(1)}ms ${drawCalls}dc ${Math.round(triangles / 1000)}k mov${own.content?.movers.moving ?? 0}/${(own.content?.movers.cost ?? 0).toFixed(2)} ${engine.ctx.car.position.toArray().map((v) => Math.round(v))} ${Math.round(engine.ctx.car.speed * 3.6)}kmh`
}

async function film(scenes: Scene[] | Scene, { columns = 6, wide = 320, high = 180, full = true } = {}) {
  const list = Array.isArray(scenes) ? scenes : [scenes]
  if (full) {
    const { regions } = world()
    for (const id of regions.data.keys()) await regions.load(id)
  }
  studio(wide, high)
  board(columns, list.reduce((sum, scene) => sum + Math.ceil((scene.frames ?? columns) / columns), 0), wide, high)
  const notes: string[] = []
  for (const scene of list) notes.push(await shoot(scene, wide, high, columns))
  document.body.append(sheet!)
  return notes
}

interface Spot {
  name: string
  index: number
  jump: number
  turn: number
  frame: number
  at: number[]
}

async function watch(seconds = 4, fps = 60, limit = 12, match = '^(movers|loose)', slack = 5) {
  const own = world()
  const { engine } = own
  studio(320, 180)
  const herds: { name: string; array: Float32Array; before: Float32Array; pace: Float32Array; worst: Map<number, Spot> }[] = []
  const known = new Set<ArrayLike<number>>()
  const want = new RegExp(match)
  engine.ctx.scene.traverse((node) => {
    if (!(node instanceof InstancedMesh)) return
    let up: any = node
    while (up && !want.test(up.name)) up = up.parent
    const array = node.instanceMatrix.array as Float32Array
    if (!up || known.has(array)) return
    known.add(array)
    herds.push({ name: `${up.name} ${node.name}`, array, before: Float32Array.from(array), pace: new Float32Array(node.count * 2).fill(NaN), worst: new Map() })
  })
  const total = Math.round(seconds * fps)
  for (let frame = 0; frame < total; frame++) {
    engine.step(1 / fps)
    for (const herd of herds) {
      const { array, before, pace, worst } = herd
      for (let i = 0; i < array.length / 16; i++) {
        const m = i * 16
        const move = Math.hypot(array[m + 12] - before[m + 12], array[m + 13] - before[m + 13], array[m + 14] - before[m + 14]) * fps
        let lean = 0
        for (let k = 0; k < 11; k++) lean = Math.max(lean, Math.abs(array[m + k] - before[m + k]))
        lean *= fps
        const jolt = Math.abs(move - pace[i * 2])
        const twist = Math.abs(lean - pace[i * 2 + 1])
        if (frame > 2 && (jolt > slack * 0.2 || twist > slack * 0.2)) {
          const known2 = worst.get(i)
          if (!known2 || jolt + twist > known2.jump + known2.turn) worst.set(i, { name: herd.name, index: i, jump: +jolt.toFixed(2), turn: +twist.toFixed(2), frame, at: [array[m + 12], array[m + 13], array[m + 14]].map((v) => +v.toFixed(1)) })
        }
        pace[i * 2] = move
        pace[i * 2 + 1] = lean
      }
      before.set(array)
    }
    if (frame % 6 === 0) await rest()
  }
  const found = herds.flatMap(({ worst }) => [...worst.values()]).sort((a, b) => b.jump + b.turn - a.jump - a.turn)
  const merged = new Map<string, Spot & { many: number }>()
  for (const spot of found) {
    const key = spot.name.replace(/-?\d+_-?\d+/g, '').replace(/\/[^/]*$/, '')
    const entry = merged.get(key)
    if (entry) entry.many++
    else merged.set(key, { ...spot, many: 1 })
  }
  return { herds: herds.length, found: found.length, list: [...merged.values()].slice(0, limit).map((s) => `${s.name.slice(0, 60)} x${s.many} jolt ${s.jump} twist ${s.turn} f${s.frame} ${s.at}`) }
}

let ahead = 0
let hooked = false
const later = (seconds: number) => {
  const { engine } = world()
  if (!hooked) engine.onFrame((frame) => {
    frame.time += ahead
    ahead = 0
  })
  hooked = true
  ahead = seconds
  engine.step(1 / 60)
  engine.step(1 / 60)
  return seconds
}

Object.assign(window, { __film: film, __watch: watch, __later: later })
