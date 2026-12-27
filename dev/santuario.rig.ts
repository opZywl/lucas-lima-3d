import { readFileSync } from 'node:fs'
import { DataTexture, PerspectiveCamera, Vector3, Vector4 } from 'three/webgpu'
import { uniform } from 'three/tsl'
import { calmness, waveHeight } from '../src/water/waves.ts'
import { Sanctuary } from '../src/sanctuary/sanctuary.ts'
import { CENTRE, LEE, smooth } from '../src/sanctuary/plan.ts'
import { DT } from './santuario.pilot.ts'
import { createIsland } from './fisica.island.ts'


const mute: any = new Proxy(function () {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : key === 'then' ? undefined : mute), apply: () => mute })

export async function openRig({ reduced = false, calm = false, freed = null as string[] | null } = {}) {
  const island = await createIsland({ regions: [], solids: false })
  const { physics, vehicle, state, events, ground } = island
  const camera = new PerspectiveCamera(60, 1.6, 0.1, 4000)
  const said: string[] = []
  const toasts: any[] = []
  const kicks: number[] = []
  const looks: number[][] = []
  events.on('toast', (toast: any) => toasts.push(toast))
  const lee = { value: new Vector4(0, 0, -2, -1) }
  const water = (physics as any).water
  if (!calm) water.waves = (x: number, z: number, time: number) => waveHeight(x, z, time, calmness(15)) * smooth(lee.value.z, lee.value.w, Math.hypot(x - lee.value.x, z - lee.value.y))
  const assets = {
    binary: async (path: string) => {
      const bytes = readFileSync(new URL(`../public/assets/${path}`, import.meta.url))
      return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    },
    texture: async () => new DataTexture(new Uint8Array(4), 1, 1),
    forget() {}
  }
  const ctx = { assets, camera, car: state, events, ground, quality: { tier: 'high' }, climate: { wind: new Vector3(), night: 0, wet: 0 }, scene: { add() {}, remove() {} } }
  const engine = { ctx, enter: async () => {}, sky: { spells: [] as any[], cloudTop: uniform(new Vector3()), radiance: (way: any) => way }, water: { lee } }
  const world: any = {
    engine,
    physics,
    vehicle,
    audio: { play: (name: string) => said.push(name) },
    rig: { kick: (power: number) => kicks.push(power), heed: (at: any) => looks.push([at.x, at.y, at.z]) },
    ui: { settings: { reduced }, achievements: freed && { ledger: { items: () => freed } } },
    weather: mute,
    wings: freed && { stage: { bones: (_: string, names: string[]) => Object.fromEntries(names.map((name, i) => [name, i])), draw: () => false, end() {} } },
    hunt: null
  }
  const sanctuary = await Sanctuary.create(world)
  let time = 0
  const frame: any = { dt: DT, time: 0 }
  const step = () => {
    physics.update(DT)
    time += DT
    frame.time = time
    camera.position.copy(state.position as any).addScaledVector(state.forward as any, -8)
    camera.position.y += 3
    camera.lookAt(state.position.x, state.position.y + 1.5, state.position.z)
    camera.updateMatrixWorld()
    sanctuary.update(frame)
  }
  const put = (x: number, y: number, z: number, yaw: number, speed = 0) => vehicle.respawn({ x: CENTRE.x + x, y, z: CENTRE.z + z, yaw, speed } as any)
  const ready = async () => {
    put(88, 0.5, 6, Math.PI / 2)
    for (let i = 0; i < 4000 && sanctuary.solid !== 'ready'; i++) {
      step()
      await new Promise((done) => setTimeout(done, 1))
    }
    return sanctuary.solid === 'ready'
  }
  const input = (wish: any = {}) => vehicle.setInput({ throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, ...wish })
  const heading = () => Math.atan2(-state.forward.x, -state.forward.z)
  return { ...island, world, engine, camera, sanctuary, said, toasts, kicks, looks, step, put, ready, input, heading, lee, get time() { return time } }
}

export type Rig = Awaited<ReturnType<typeof openRig>>

export * from './santuario.pilot.ts'
export { CENTRE, LEE }
