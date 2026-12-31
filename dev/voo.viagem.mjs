import './dragoes.hook.mjs'
import { packs, pointsOf } from './voo.air.mjs'

globalThis.self ??= globalThis
const { Group, MeshBasicMaterial, PerspectiveCamera, Vector3 } = await import('three/webgpu')
const { createIsland, REGIONS, layout } = await import('./fisica.island.ts')
const { upright } = await import('./fisica.rig.ts')
const { Taxi } = await import('../src/skies/carpets/taxi.ts')
const { plan } = await import('../src/skies/ways.ts')

export const DT = 1 / 60
export { layout, plan, upright }

export async function openTrip({ aspect = 16 / 9 } = {}) {
  const island = await createIsland({ regions: [...new Set([...REGIONS, ...packs])] })
  const { physics, vehicle, state, events, ground } = island
  const camera = new PerspectiveCamera(50, aspect, 0.1, 4000)
  const heard = { interact: [] }
  const log = { prompts: [], toasts: [], wonders: [], sounds: [], confetti: 0, snaps: 0, glides: 0 }
  events.on('wonder', ({ id }) => log.wonders.push(id))
  const rig = {
    view: 'chase',
    still: false,
    snap: () => log.snaps++,
    glide: () => log.glides++,
    kick: () => {}
  }
  const points = pointsOf('carpet').map((point) => ({ ...point, region: point.pack }))
  const world = {
    started: true,
    paused: false,
    engine: { ctx: { ground, camera, car: state, events } },
    physics,
    vehicle,
    rig,
    input: { mode: 'drive', lookX: 0, lookY: 0, zoom: 1, on: (name, run) => (heard[name].push(run), () => {}) },
    ui: { prompt: (prompt) => log.prompts.push(prompt?.label.en ?? null), toast: (text) => log.toasts.push(text.en) },
    blast: null,
    progress: { confetti: () => log.confetti++ },
    regions: { ready: new Set(packs), points: () => points }
  }
  const parent = new Group()
  const taxi = Taxi.open(world, new MeshBasicMaterial(), parent)
  const scene = { car: state.position, pace: 0, eye: camera.position, train: null, gate: null, calm: false, here: null, say: (name) => (log.sounds.push(name), true) }
  const hands = { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false }
  const chase = new Vector3()
  const step = (input = {}, dt = DT) => {
    vehicle.setInput({ ...hands, ...input })
    physics.focus.x = state.position.x
    physics.focus.y = state.position.y
    physics.focus.z = state.position.z
    physics.update(dt)
    if (rig.view === 'chase') {
      const { x, y, z } = state.position
      const f = state.forward
      camera.position.set(x - f.x * 9, y + 4, z - f.z * 9)
      camera.lookAt(chase.set(x, y + 1, z))
    }
    camera.updateMatrixWorld(true)
    taxi.update(dt, scene)
  }
  const put = (dock, { side = 0, along = 0, turn = 0, speed = 0 } = {}) => {
    const [x, y, z, yaw] = plan.docks[dock]
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    vehicle.respawn({ x: x + side * c + along * s, y: y - 0.05, z: z - side * s + along * c, yaw: yaw + turn, speed })
  }
  const press = () => heard.interact.forEach((run) => run())
  const wheels = () => vehicle.wheels.reduce((sum, wheel) => sum + (wheel.contact ? 1 : 0), 0)
  return { ...island, camera, rig, world, taxi, scene, log, step, put, press, wheels }
}
