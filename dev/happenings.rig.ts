import { readFileSync } from 'node:fs'
import { BoxGeometry, PerspectiveCamera } from 'three/webgpu'
import { float } from 'three/tsl'
import { tempo } from '../src/core/tempo.ts'
import { Happenings } from '../src/happenings/happenings.ts'
import type { BiomeId, Text } from '../src/types.ts'
import { createIsland, layout, type IslandOptions } from './fisica.island.ts'

export const DT = 1 / 60

const quiet: any = new Proxy(function () {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : key === 'then' ? undefined : quiet), apply: () => quiet })

class Leaf {
  className = ''
  textContent = ''
  innerHTML = ''
  hidden = false
  style: any = {}
  dataset: any = {}
  children: any[] = []
  classList = { add() {}, remove() {}, toggle() {}, contains: () => false }
  get firstElementChild() {
    return this.children[0]
  }
  append(...more: any[]) {
    this.children.push(...more)
  }
  setAttribute() {}
  addEventListener() {}
  animate() {
    return { finished: Promise.resolve() }
  }
  remove() {}
}

export interface StageOptions extends IslandOptions {
  biome?: BiomeId
  lang?: 'pt' | 'en'
  seed?: number
  extra?: (world: any) => Promise<{ step(dt: number, time: number): void } | void>
}

export const withHunt = async (world: any) => {
  const { FakeFlock } = await import('./cacadores.rig.ts')
  const { Hunt } = await import('../src/hunt/hunt.ts')
  const file = (path: string) => readFileSync(new URL(`../public/assets/${path}`, import.meta.url))
  const { ctx } = world.engine
  ctx.assets = { json: async (path: string) => JSON.parse(file(path).toString()), binary: async (path: string) => new Uint8Array(file(path)) }
  world.engine.water = { height: (x: number, z: number, time: number) => Math.sin(x * 0.05 + time * 0.9) * 0.5 + Math.sin(z * 0.07 - time * 1.1) * 0.35 }
  world.blast = { show: quiet }
  world.regions = { data: new Map([['costa', JSON.parse(file('biomes/costa.json').toString())]]) }
  const flock = new FakeFlock()
  world.wings = { beasts: { flock, met: null, meet(fleet: any) { this.met = fleet } } }
  world.parts = []
  world.hunt = await Hunt.create(world, 77123)
  world.hunt.raids.wait = 1e9
  return { step: (dt: number, time: number) => (flock.step(dt, time), world.hunt.update({ dt, time, frame: 0 })) }
}

const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export async function openStage({ biome = 'lucas', lang = 'pt', seed = 7, extra, ...options }: StageOptions = {}) {
  const page = globalThis as any
  Math.random = dice(seed)
  const alarms = new Map<number, { at: number; run: () => void }>()
  let clock = 0
  let ticket = 0
  page.document ??= { createElement: () => new Leaf() }
  page.window = { performance, setTimeout: (run: () => void, wait: number) => (alarms.set(++ticket, { at: clock + wait / 1000, run }), ticket), clearTimeout: (id: number) => alarms.delete(id) }
  page.clearTimeout = ((drop) => (id: any) => (alarms.delete(id) ? undefined : drop(id)))(page.clearTimeout)
  const island = await createIsland(options)
  const { physics, vehicle, state, events, ground } = island
  const camera = new PerspectiveCamera(50, 1.6, 0.1, 4000)
  const said: string[] = []
  const toasts: string[] = []
  const news: string[] = []
  events.on('happening', ({ id, state: now }: any) => news.push(`${clock.toFixed(1)} ${now} ${id}`))
  const climate = { biome, wind: { x: 0, y: 0, z: 0 } }
  const engine: any = { ctx: { camera, car: state, events, ground, climate, quality: { tier: 'high' }, assets: {}, scene: { add() {}, remove() {} } }, layout, climate, warm: async () => {}, enter: async () => {}, sky: { spells: [] }, maps: { heightAt: () => float(0) } }
  const world: any = {
    engine,
    physics,
    vehicle,
    started: true,
    paused: false,
    ui: { element: new Leaf(), settings: { reduced: false }, locale: { lang, t: (text: Text) => text[lang] }, modal: false, photographing: false, prompt() {}, toast: (text: Text, more?: Text) => toasts.push(`${text.pt}${more ? ` ${more.pt}` : ''}`), notes: { hold() {} } },
    audio: { play: (name: string) => said.push(name) },
    input: { on() {} },
    game: { course: null, guide: { nearest: () => -1 } },
    rig: quiet,
    progress: { confetti() {} },
    blast: null,
    hunt: null,
    wings: null
  }
  const more = await extra?.(world)
  const box = new BoxGeometry(1, 1, 1)
  const { Models } = await import('../src/happenings/models.ts')
  Models.prototype.load = async () => {}
  Models.prototype.get = () => box
  const happenings = await Happenings.create(world)
  world.happenings = happenings
  happenings.director.left = 1e9
  const frame: any = { dt: DT, time: 0 }
  const each: ((dt: number) => void)[] = []
  const step = () => {
    const dt = tempo.step(DT)
    physics.focus.x = state.position.x
    physics.focus.y = state.position.y
    physics.focus.z = state.position.z
    physics.update(dt)
    clock += dt
    frame.dt = dt
    frame.time = clock
    camera.position.set(state.position.x - state.forward.x * 8, state.position.y + 3, state.position.z - state.forward.z * 8)
    camera.lookAt(state.position.x, state.position.y + 1.5, state.position.z)
    camera.updateMatrixWorld()
    more?.step(dt, clock)
    for (const run of each) run(dt)
    happenings.director.left = 1e9
    happenings.update(frame)
    for (const [id, { at, run }] of alarms) if (at <= clock) (alarms.delete(id), run())
  }
  const input = (wish: any = {}) => vehicle.setInput({ throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, ...wish })
  const put = (x: number, z: number, yaw = 0, more: any = {}) => {
    vehicle.respawn({ x, z, yaw, ...more } as any)
    for (let i = 0; i < 30; i++) (input(), step())
  }
  const settle = () => new Promise((done) => setImmediate(done))
  const start = async (id: string) => {
    happenings.stop()
    for (let i = 0; i < 1500 && happenings.phase !== 'idle'; i++) step()
    if (!happenings.start(id)) return false
    const limit = performance.now() + 30000
    while ((happenings.phase as string) === 'loading' && performance.now() < limit) await new Promise((done) => setTimeout(done, 1))
    return (happenings.phase as string) === 'soon'
  }
  const count = () => ({ bodies: physics.world.bodies.len(), colliders: physics.world.colliders.len(), spells: engine.sky.spells.length })
  return { ...island, world, camera, happenings, said, toasts, news, step, input, put, start, count, each, settle, get clock() { return clock } }
}

export type Stage = Awaited<ReturnType<typeof openStage>>

const lanes = [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.35, -1.35]

export class Player {
  readonly #stage: Stage
  pace = 13
  lag = 0.12
  boost = false
  wary = true
  stucks = 0
  resets = 0
  #think = 0
  #stuck = 0
  #back = 0
  #turn = 1
  #side = 1
  #row = 0
  #last = -99
  #round = 0
  #loose = 0
  #wish = { throttle: 0, brake: 0, steer: 0, boost: false }

  constructor(stage: Stage) {
    this.#stage = stage
  }

  drive(aim: { x: number; z: number; pace?: number; ram?: boolean; wait?: boolean; stop?: boolean } | null, dt = DT) {
    const { state, physics, clock, input, vehicle } = this.#stage
    if (!aim) return input()
    const { position, forward, velocity } = state as any
    const real = Math.hypot(velocity.x, velocity.z) / 2.4
    this.#stuck = real < 0.8 && this.#back <= 0 && !aim.wait ? this.#stuck + dt : 0
    if (this.#stuck > 1.2) {
      this.#row = clock - this.#last < 7 ? this.#row + 1 : 0
      this.#last = clock
      this.#stuck = 0
      this.#back = 1.4
      this.stucks++
      this.#turn = Math.random() < 0.5 ? 1 : -1
      if (this.#row > 3) {
        this.#row = 0
        this.resets++
        this.#back = 0
        vehicle.respawn((vehicle as any).safe)
      }
    }
    if (this.#back > 0) {
      this.#back -= dt
      return input({ brake: 1, steer: this.#turn })
    }
    if (this.#loose > 0) {
      this.#loose -= dt
      return input({ throttle: 1 })
    }
    this.#think -= dt
    if (this.#think <= 0) {
      this.#think = this.lag
      let dx = aim.x - position.x
      let dz = aim.z - position.z
      const away = Math.hypot(dx, dz)
      if (this.wary && !aim.ram) {
        const straight = Math.atan2(dx, dz)
        const reach = Math.min(away, 7 + real * 0.9)
        for (const side of lanes) {
          const angle = straight + side * this.#side
          const ray = { x: Math.sin(angle), y: 0, z: Math.cos(angle) }
          const shut = [0, 1.25, -1.25].some((off) => physics.raycast({ x: position.x + ray.z * off, y: position.y + 0.8, z: position.z - ray.x * off } as any, ray as any, reach, 'solid'))
          if (shut) continue
          if (side) this.#side *= Math.sign(side)
          dx = ray.x * away
          dz = ray.z * away
          break
        }
      }
      const turn = Math.atan2(forward.x * dz - forward.z * dx, forward.x * dx + forward.z * dz)
      this.#round = Math.abs(turn) > 0.9 && away < 16 ? this.#round + this.lag : 0
      if (this.#round > 1.5) (this.#round = 0), (this.#loose = 0.9)
      const bend = away / (2 * Math.max(0.05, Math.abs(turn) > Math.PI / 2 ? 1 : Math.sin(Math.abs(turn))))
      const curve = aim.ram ? 99 : Math.max(3.5, Math.sqrt(8 * bend))
      const wanted = Math.min(aim.pace ?? this.pace, curve, aim.ram ? 99 : aim.stop ? away * 1.1 - 0.6 : 6 + away * 1.5)
      this.#wish.steer = turn > 0.07 ? 1 : turn < -0.07 ? -1 : 0
      this.#wish.throttle = real < wanted ? 1 : 0
      this.#wish.brake = real > wanted + (aim.stop ? 1 : 3) ? 1 : 0
      this.#wish.boost = this.boost && Math.abs(turn) < 0.4 && real > 5
    }
    input(this.#wish)
  }

  nearest<T extends { x: number; z: number }>(list: readonly T[]): T | null {
    const { x, z } = this.#stage.state.position
    let best: T | null = null
    let gap = Infinity
    for (const item of list) {
      const away = Math.hypot(item.x - x, item.z - z)
      if (away < gap) [best, gap] = [item, away]
    }
    return best
  }
}
