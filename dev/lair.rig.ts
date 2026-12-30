import { readFileSync } from 'node:fs'
import { PerspectiveCamera } from 'three/webgpu'
import { Lair } from '../src/lair/lair.ts'
import { CENTRE, FLOOR, TURN, outward } from '../src/lair/plan.ts'
import { createIsland } from './fisica.island.ts'

export const DT = 1 / 60

export async function openRig({ regions = [] as string[], home = false } = {}) {
  const island = await createIsland({ regions, solids: regions.length > 0 })
  const { physics, vehicle, state, events, ground } = island
  const camera = new PerspectiveCamera(50, 1.6, 0.1, 4000)
  const breu = { home }
  const assets = {
    binary: async (path: string) => {
      const bytes = readFileSync(new URL(`../public/assets/${path}`, import.meta.url))
      return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    },
    forget() {}
  }
  const toasts: any[] = []
  const said: string[] = []
  const won: string[] = []
  events.on('toast', (toast: any) => toasts.push(toast))
  const ctx = { assets, camera, car: state, events, ground, quality: { tier: 'high' }, scene: { add() {}, remove() {} } }
  const engine = { ctx, warm: async () => {}, enter: async () => {}, sky: { spells: [] as any[] } }
  const world: any = { engine, physics, vehicle, audio: { play: (name: string) => said.push(name), learn() {} }, ui: { settings: { reduced: false }, achievements: { ledger: { reach: (stat: string) => won.push(stat) } } }, wings: { beasts: { breu, realm: { field: null } } } }
  const lair = await Lair.create(world)
  await lair.open()
  const frame: any = { dt: DT, time: 0 }
  const step = () => {
    physics.focus.x = state.position.x
    physics.focus.y = state.position.y
    physics.focus.z = state.position.z
    physics.update(DT)
    frame.time += DT
    camera.position.copy(state.position as any).addScaledVector(state.forward as any, -8)
    camera.position.y += 3
    lair.update(frame)
  }
  const put = (u: number, y: number, v: number, turn = 0, speed = 0) => {
    const [x, z] = outward(u, v)
    vehicle.respawn({ x, y, z, yaw: TURN + turn, speed } as any)
  }
  const input = (wish: any = {}) => vehicle.setInput({ throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, ...wish })
  const ready = async () => {
    put(0, FLOOR + 0.6, 44)
    for (let i = 0; i < 4000 && lair.solid !== 'ready'; i++) {
      step()
      await new Promise((done) => setTimeout(done, 0))
    }
    put(0, FLOOR + 0.6, 44)
    return lair.solid === 'ready'
  }
  return { ...island, world, camera, lair, breu, toasts, said, won, step, put, input, ready, frame }
}

export type Rig = Awaited<ReturnType<typeof openRig>>
export { CENTRE, FLOOR, TURN, outward }
