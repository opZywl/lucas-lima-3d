import { Vector3 } from 'three/webgpu'
import { tempo } from '../src/core/tempo.ts'
import type { World } from '../src/world/world.ts'

const pause = (ms = 0) => new Promise((done) => setTimeout(done, ms))
const world = () => (window as any).__world as World

interface Scene {
  at: { x: number; z: number; yaw: number; speed?: number; y?: number }
  seconds: number
  every?: number
  view?: string
  warm?: number
  side?: number
  eye?: [number, number, number, number, number, number]
  region?: string
  tidy?: boolean
  drive(t: number, world: World): Record<string, unknown>
  begin?(world: World): void
}

const go = { throttle: 1 }
const fast = { throttle: 1, boost: true }
const spot = { x: 0, z: 40, yaw: 0 }

const bomb = (away: number, side: number, power = 9) => (w: World) => {
  const { position, forward } = w.engine.ctx.car
  const at = new Vector3(position.x - forward.x * away - forward.z * side, position.y + 0.2, position.z - forward.z * away + forward.x * side)
  w.physics.blast(at, 7, power)
  w.engine.ctx.events.emit('boom', { position: at, radius: 7, source: 'bomb', car: true })
}

const over = (w: World) => {
  const { body } = w.vehicle
  const { x, y, z } = body.translation()
  body.setTranslation({ x, y: y + 2.2, z }, true)
  body.setRotation({ x: 0, y: 0, z: 1, w: 0.04 }, true)
}

const sweep = (w: World, { x, z, yaw }: Scene['at']) => {
  const ahead = [-Math.sin(yaw), -Math.cos(yaw)]
  for (const body of w.physics.dynamics.bodies) {
    const at = body.translation()
    const along = (at.x - x) * ahead[0] + (at.z - z) * ahead[1]
    if (along > -4 && along < 80 && Math.abs((at.z - z) * ahead[0] - (at.x - x) * ahead[1]) < 3) body.setEnabled(false)
  }
}

const sides = (t: number) => ({ throttle: 1, steer: t < 0.7 ? 0 : t < 1.3 ? 1 : t < 1.9 ? -1 : 0, handbrake: 0, brake: 0 })

export const scenes: Record<string, Scene> = {
  stack: { at: { x: 17.4, z: 66, yaw: 0, speed: 20 }, seconds: 1.9, every: 0.12, eye: [31, 18.5, 50, 17, 15.5, 40], drive: () => go },
  pile: { at: { x: 169.6, z: 335, yaw: 1.5708, speed: 27 }, seconds: 1.9, every: 0.12, warm: 0.05, region: 'praia', eye: [150, 7.5, 351, 145, 1.5, 334], drive: () => fast },
  pins: { at: { x: 27, z: -295.29, yaw: -1.48, speed: 18 }, seconds: 1.9, every: 0.12, region: 'natal', eye: [42, 40.5, -306, 48, 36.3, -297], drive: () => go },
  strike: { at: { x: 12, z: -294.75, yaw: -1.48, speed: 17 }, seconds: 2.8, every: 0.18, region: 'natal', eye: [42, 41.5, -308, 42, 36.3, -297], drive: (t) => (t < 0.8 ? go : { handbrake: 1 }) },
  hall: { at: { x: -6.8, z: 151.6, yaw: 3.092, speed: 24 }, seconds: 2.9, every: 0.18, drive: () => go },
  roof: { at: { x: -6.8, z: 146, yaw: 3.092, speed: 24 }, seconds: 3.6, every: 0.23, view: 'diorama', drive: () => go },
  under: { at: { x: 117.2, z: 288, yaw: 2.98, speed: 24 }, seconds: 2.8, every: 0.18, region: 'praia', drive: () => ({ throttle: 0.7 }) },
  cliff: { at: { x: -374.6, z: -285.4, yaw: 0, speed: 8 }, seconds: 2.6, every: 0.17, region: 'serra', drive: () => go },
  domino: { at: { x: 54.4, z: 49.4, yaw: -0.44, speed: 14 }, seconds: 3, every: 0.19, eye: [52, 24, 24, 63, 14.5, 31], drive: (t) => (t < 0.25 ? { throttle: 0.5 } : { handbrake: 1 }) },
  crates: { at: { x: 17.4, z: 68, yaw: 0, speed: 26 }, seconds: 1.9, every: 0.12, drive: () => fast },
  wreck: { at: spot, seconds: 3.2, every: 0.2, begin: (w) => (bomb(0.8, 0.6, 24)(w), bomb(0.8, 0.6, 24)(w)), drive: () => ({}) },
  turtle: { at: spot, seconds: 2.4, every: 0.15, begin: over, drive: () => ({}) },
  wheels: { at: spot, seconds: 2.4, every: 0.15, side: 5, drive: sides },
  land: { at: { ...spot, speed: 14 }, seconds: 1.8, every: 0.12, side: 6, drive: (t) => ({ throttle: 1, hop: t < 0.25 ? 1 : 0 }) },
  rock: { at: { x: -55.2, z: 334.7, yaw: 2.62, speed: 13 }, seconds: 0.8, every: 0.05, warm: 0.6, side: 5, region: 'praia', drive: () => ({ throttle: 0.4 }) },
  ledge: { at: { x: 43.0, z: 73.8, yaw: 2.88, speed: 13 }, seconds: 0.8, every: 0.05, warm: 0.6, side: 5, drive: () => ({ throttle: 0.4 }) },
  trunk: { at: { x: -135.1, z: 354.2, yaw: 6.02, speed: 13 }, seconds: 0.8, every: 0.05, warm: 0.6, side: 5, region: 'praia', drive: () => ({ throttle: 0.4 }) },
  start: { at: spot, seconds: 1.5, every: 0.125, drive: () => go },
  boost: { at: spot, seconds: 1.5, every: 0.125, drive: () => fast },
  hop: { at: { ...spot, speed: 12 }, seconds: 0.95, every: 0.08, drive: (t) => ({ throttle: 1, hop: t < 0.12 ? 1 : 0 }) },
  back: { at: { ...spot, speed: 20 }, seconds: 0.95, every: 0.08, drive: (t) => ({ throttle: t < 0.15 || t > 0.5 ? 1 : 0, hop: t < 0.12 ? 1 : 0, brake: t > 0.15 && t < 0.45 ? 1 : 0 }) },
  drift: { at: { ...spot, speed: 24 }, seconds: 2.4, every: 0.2, drive: (t) => ({ throttle: 1, steer: t < 1.6 ? 1 : 0, handbrake: t < 1.6 ? 1 : 0 }) },
  brake: { at: { ...spot, speed: 30 }, seconds: 1.25, every: 0.08, side: 8, drive: () => ({ handbrake: 1 }) },
  spin: { at: { ...spot, speed: 26 }, seconds: 1.25, every: 0.08, drive: (t) => (t < 0.9 ? { handbrake: 1, steer: 1 } : go) },
  blast: { at: spot, seconds: 1.9, every: 0.16, begin: bomb(1.2, 1.6), drive: () => ({}) },
  ramp: { at: { x: 145.8, z: 279.5, yaw: -1.4715, speed: 38 }, seconds: 1.9, every: 0.12, warm: 0.05, tidy: true, drive: () => fast },
  leap: { at: { x: 145.8, z: 279.5, yaw: -1.4715, speed: 38 }, seconds: 1.6, every: 0.1, warm: 0.05, side: 9, tidy: true, drive: () => fast },
  pier: { at: { x: 71, z: 352, y: 5.15, yaw: Math.PI, speed: 34 }, seconds: 3.2, every: 0.2, region: 'praia', drive: () => fast },
  river: { at: { x: -200, z: 92, yaw: Math.PI / 2, speed: 20 }, seconds: 3.8, every: 0.24, drive: () => go },
  wall: { at: { x: 0, z: 40, yaw: Math.PI / 2, speed: 40 }, seconds: 2.4, every: 0.15, drive: (t) => (t < 0.9 ? fast : {}) },
  lowrider: { at: spot, seconds: 1.9, every: 0.16, drive: (t) => ({ lift: t < 0.6 ? [1, 1, 0, 0] : t < 1.2 ? [1, 0, 1, 0] : [0, 0, 1, 1] }) }
}

export async function play(name: string, { fps = 60, columns = 4, wide = 480, show = true, slow = 0, trace = false, at }: { trace?: boolean; fps?: number; columns?: number; wide?: number; show?: boolean; slow?: number; at?: Partial<Scene['at']> } = {}) {
  const w = world()
  const scene = scenes[name]
  const { engine, vehicle, rig, input } = w
  const { renderer, car, camera, events } = engine.ctx
  document.querySelectorAll('canvas[data-film]').forEach((node) => node.remove())
  if (scene.region) await w.regions.load(scene.region)
  renderer.setAnimationLoop(null)
  tempo.clear()
  vehicle.respawn({ ...scene.at, ...at })
  if (scene.tidy) sweep(w, scene.at)
  rig.cabin ??= w.car.body.matrix
  rig.view = (scene.view ?? 'chase') as typeof rig.view
  rig.snap(car)
  const update = input.update
  const look = rig.update
  const eye = new Vector3()
  if (scene.side || scene.eye)
    rig.update = (...given: Parameters<typeof look>) => {
      look.apply(rig, given)
      if (scene.eye) {
        camera.position.fromArray(scene.eye)
        camera.lookAt(scene.eye[3], scene.eye[4], scene.eye[5])
        return
      }
      const { forward, position } = car
      eye.set(-forward.z, 0, forward.x).normalize().multiplyScalar(scene.side!)
      camera.position.copy(position).add(eye).addScaledVector(forward, scene.side! * 0.35)
      camera.position.y += 1.1
      camera.lookAt(position.x, position.y + 0.6, position.z)
    }
  let t = -(scene.warm ?? 0.3)
  input.update = () => {
    const wanted = t < 0 ? (scene.at.speed ? { throttle: 1 } : {}) : scene.drive(t, w)
    Object.assign(input, { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, hop: 0, lift: [0, 0, 0, 0], lookX: 0, lookY: 0, zoom: 1 }, wanted)
  }
  const dt = 1 / fps
  const frames = Math.ceil(scene.seconds / (scene.every ?? 0.1))
  const source = renderer.domElement as HTMLCanvasElement
  const tall = Math.round((wide * source.height) / source.width)
  const sheet = document.createElement('canvas')
  sheet.dataset.film = name
  sheet.width = columns * wide
  sheet.height = Math.ceil(frames / columns) * tall
  sheet.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;object-fit:contain;background:#111;z-index:99999'
  const ink = sheet.getContext('2d')!
  const track: number[][] = []
  const point = new Vector3()
  const heard: string[] = []
  const trail: string[] = []
  const offs = (['hop', 'flip', 'crash', 'wreck', 'repaired', 'turtle', 'lowrider'] as const).map((event) => events.on(event, (value: any) => heard.push(`${t.toFixed(2)} ${event}${value?.kind ? ` ${value.kind}` : ''}`)))
  let k = 0
  let next = 0
  let begun = false
  while (t < scene.seconds) {
    if (t >= 0 && !begun) {
      begun = true
      if (slow) tempo.slow(slow, scene.seconds, 0.05, 0.2)
      scene.begin?.(w)
    }
    const step = tempo.step(dt)
    engine.step(step)
    if (t >= next && k < frames) {
      const x = (k % columns) * wide
      const y = Math.floor(k / columns) * tall
      ink.drawImage(source, x, y, wide, tall)
      ink.fillStyle = '#000'
      ink.fillRect(x, y, 214, 22)
      ink.fillStyle = '#fff'
      ink.font = '14px monospace'
      ink.fillText(`${name} ${t.toFixed(2)}s ${(car.speed * 3.6).toFixed(0)}km/h`, x + 6, y + 16)
      if (trace) trail.push(`${t.toFixed(1)} eye ${rig.eye.toArray().map((v) => v.toFixed(0))} at ${rig.target.toArray().map((v) => v.toFixed(0))} car ${car.position.toArray().map((v) => v.toFixed(0))} ${car.wrecked ? 'W' : '-'}`)
      k++
      next += scene.every ?? 0.1
    }
    point.copy(car.position).project(camera)
    track.push([t, point.x, point.y, camera.position.x, camera.position.y, camera.position.z, car.speed, car.position.y])
    t += dt
    await pause()
  }
  input.update = update
  rig.update = look
  for (const off of offs) off()
  if (show) document.body.append(sheet)
  let jitter = 0
  for (let i = 2; i < track.length; i++) if (track[i][0] > 0.1) for (const c of [1, 2]) jitter = Math.max(jitter, Math.abs(track[i][c] - 2 * track[i - 1][c] + track[i - 2][c]))
  return { ...(trace && { trail }), heard, jitter: +jitter.toFixed(4), top: +Math.max(...track.map((row) => row[7])).toFixed(2), kmh: Math.round(Math.max(...track.map((row) => row[6])) * 3.6), end: car.position.toArray().map((value) => +value.toFixed(1)) }
}

export const approach = (w: World, x: number, z: number, far = 13) => {
  const { ground } = w.engine.ctx
  let best = { x, z, yaw: 0, room: -1 }
  for (let k = 0; k < 24; k++) {
    const angle = (k * Math.PI) / 12
    const sx = x + Math.sin(angle) * far
    const sz = z + Math.cos(angle) * far
    const from = new Vector3(sx, ground.height(sx, sz) + 1.3, sz)
    const to = new Vector3(x, ground.height(x, z) + 1.3, z)
    if (Math.abs(from.y - to.y) > 3 || ground.water(sx, sz) > from.y) continue
    const room = w.physics.clearance(from, to, 'solid')
    if (room > best.room) best = { x: sx, z: sz, yaw: angle, room }
  }
  return best
}

export async function spots(list: [number, number][], { columns = 6, wide = 420, yaw = 0.6, seconds = 0.7, from = [6.5, 4.5, 6.5], ram = 0, view = '' } = {}) {
  const w = world()
  const { engine, vehicle, rig, input } = w
  const { renderer, car, camera, ground } = engine.ctx
  document.querySelectorAll('canvas[data-film]').forEach((node) => node.remove())
  renderer.setAnimationLoop(null)
  tempo.clear()
  const source = renderer.domElement as HTMLCanvasElement
  const tall = Math.round((wide * source.height) / source.width)
  const sheet = document.createElement('canvas')
  sheet.dataset.film = 'spots'
  sheet.width = columns * wide
  sheet.height = Math.ceil(list.length / columns) * tall
  sheet.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;object-fit:contain;background:#111;z-index:99999'
  const ink = sheet.getContext('2d')!
  const update = input.update
  const look = rig.update
  input.update = () => void Object.assign(input, { throttle: ram ? 0.5 : 0, brake: 0, steer: 0, handbrake: ram ? 0 : 1, boost: false, hop: 0, lift: [0, 0, 0, 0], lookX: 0, lookY: 0, zoom: 1 })
  rig.update = (...given: Parameters<typeof look>) => {
    look.apply(rig, given)
    if (view) return
    camera.position.set(car.position.x + from[0], car.position.y + from[1], car.position.z + from[2])
    camera.position.y = Math.max(camera.position.y, ground.height(camera.position.x, camera.position.z) + 1)
    camera.lookAt(car.position.x, car.position.y + 0.5, car.position.z)
  }
  const told: string[] = []
  const before = rig.view
  rig.cabin ??= w.car.body.matrix
  if (view) rig.view = view as typeof rig.view
  for (const [k, [x, z]] of list.entries()) {
    if (ram) vehicle.respawn({ ...approach(w, x, z), speed: ram })
    else vehicle.respawn({ x, z, y: ground.height(x, z) + 0.4, yaw })
    rig.snap(car)
    engine.climate.settle(x, z)
    const steps = Math.round(seconds * 30)
    for (let i = 0; i <= steps; i++) {
      await pause()
      engine.step(tempo.step(1 / 30))
    }
    const left = (k % columns) * wide
    const top = Math.floor(k / columns) * tall
    ink.drawImage(source, left, top, wide, tall)
    ink.fillStyle = '#000'
    ink.fillRect(left, top, 130, 20)
    ink.fillStyle = '#fff'
    ink.font = '14px monospace'
    ink.fillText(`${k + 1}: ${x},${z}`, left + 6, top + 15)
    told.push(`${k + 1} moved ${Math.hypot(car.position.x - x, car.position.z - z).toFixed(1)} up ${(car.position.y - ground.height(car.position.x, car.position.z)).toFixed(1)}`)
  }
  input.update = update
  rig.update = look
  rig.view = before
  document.body.append(sheet)
  return told
}
