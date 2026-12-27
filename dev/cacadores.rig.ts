import { readFileSync } from 'node:fs'
import { PerspectiveCamera, Vector3 } from 'three/webgpu'
import { float } from 'three/tsl'
import { Hunt } from '../src/hunt/hunt.ts'
import type { Captive, Flock, Fugitive, Prey, Quarry } from '../src/hunt/pact.ts'
import { createIsland } from './fisica.island.ts'

const file = (path: string) => readFileSync(new URL(`../public/assets/${path}`, import.meta.url))

export class FakePrey implements Prey {
  x = 0
  y = 60
  z = 0
  vx = 0
  vy = 0
  vz = 0
  free = true
  nets = 0
  dodges = 0
  target: Quarry | null = null
  age = 0
  bites = 0
  readonly kin: 'breu' | 'brasa'
  readonly size: number

  constructor(kin: 'breu' | 'brasa', size: number) {
    this.kin = kin
    this.size = size
  }

  threatened() {
    this.dodges++
  }

  netted(seconds: number) {
    this.nets++
    this.age = -seconds
  }

  step(dt: number, clock: number) {
    this.age += dt
    const { target } = this
    const home = { x: Math.cos(clock * 0.02 + this.size) * 700, y: 90, z: Math.sin(clock * 0.02 + this.size) * 700 }
    const goal = target && target.sound ? { x: target.x, y: target.y + 9, z: target.z } : home
    if (target && !target.sound) this.target = null
    const dx = goal.x - this.x
    const dy = goal.y - this.y
    const dz = goal.z - this.z
    const away = Math.hypot(dx, dy, dz) || 1
    const quick = Math.min(26, away * 2)
    this.vx = (dx / away) * quick
    this.vy = (dy / away) * quick
    this.vz = (dz / away) * quick
    this.x += this.vx * dt
    this.y += this.vy * dt
    this.z += this.vz * dt
    if (!target || away > 14 || this.age < 1.4) return
    this.age = 0
    this.bites++
    target.hit('fire', { x: target.x + 1, y: target.y + 2, z: target.z + 1 }, 0.5)
  }
}

export class FakeCaptive implements Captive {
  kin: 'cub' | 'brasa'
  size = 1
  gone = false
  released = 0
  disposed = 0
  at = [0, 0, 0]
  constructor(kin: 'cub' | 'brasa') {
    this.kin = kin
  }

  place(x: number, y: number, z: number) {
    this.at = [x, y, z]
  }

  mood() {}

  release() {
    this.released++
    this.gone = true
  }

  dispose() {
    this.disposed++
    this.gone = true
  }
}

export class FakeFugitive extends FakePrey implements Fugitive {
  done = false
  route: readonly (readonly [number, number, number])[] = []
  pace = 13
  wish = 1
  hurry = 1
  leg = 0
  part = 0

  lead(route: readonly (readonly [number, number, number])[], speed: number) {
    this.route = route
    this.pace = Math.min(27, Math.max(6, speed))
    this.leg = 0
    this.part = 0
  }

  haste(factor: number) {
    this.wish = Math.min(2, Math.max(0.4, factor))
  }

  leave() {
    this.done = true
  }

  step(dt: number) {
    if (this.done) {
      this.y += dt * 14
      return
    }
    this.hurry += (this.wish - this.hurry) * (1 - Math.exp(-1.6 * dt))
    let go = this.pace * this.hurry * dt
    const { x, y, z } = this
    while (go > 0 && this.leg < this.route.length - 1) {
      const [ax, ay, az] = this.route[this.leg]
      const [bx, by, bz] = this.route[this.leg + 1]
      const long = Math.hypot(bx - ax, by - ay, bz - az)
      const take = Math.min(go, long - this.part)
      this.part += take
      go -= take
      const t = this.part / long
      this.x = ax + (bx - ax) * t
      this.y = ay + (by - ay) * t
      this.z = az + (bz - az) * t
      if (this.part >= long - 1e-6) {
        this.leg++
        this.part = 0
      }
    }
    this.vx = (this.x - x) / dt
    this.vy = (this.y - y) / dt
    this.vz = (this.z - z) / dt
    if (this.leg >= this.route.length - 2) this.leave()
  }
}

export class FakeFlock implements Flock {
  readonly prey: FakePrey[] = [new FakePrey('breu', 9), new FakePrey('brasa', 4), new FakePrey('brasa', 4.2)]
  readonly captives: FakeCaptive[] = []
  assaults = 0

  captive(kin: 'cub' | 'brasa') {
    if (this.captives.filter(({ gone }) => !gone).length >= 8) return null
    const one = new FakeCaptive(kin)
    this.captives.push(one)
    return one
  }

  fugitive(_kin: unknown, from: { x: number; y: number; z: number }) {
    const one = new FakeFugitive('brasa', 3)
    Object.assign(one, { x: from.x, y: from.y, z: from.z })
    this.prey.push(one)
    return one
  }

  assault(target: Quarry) {
    if (!target.sound) return null
    const one = this.prey[this.assaults++ % 2]
    one.target = target
    return one.kin as 'breu' | 'brasa'
  }

  step(dt: number, clock: number) {
    for (const one of this.prey) one.step(dt, clock)
    for (let i = this.prey.length - 1; i > 2; i--) if ((this.prey[i] as FakeFugitive).done && this.prey[i].y > 60) this.prey.splice(i, 1)
  }
}

const quiet = () => new Proxy({}, { get: () => () => undefined }) as any

export async function openHunt({ tier = 'high' as const, seed = 77123 } = {}) {
  const island = await createIsland()
  const { physics, vehicle, state, events, ground } = island
  const camera = new PerspectiveCamera(50, 16 / 9, 0.3, 1600)
  const flock = new FakeFlock()
  const sounds: string[] = []
  const heard: { name: string; detail: any }[] = []
  for (const name of ['rescue', 'sunk', 'netted', 'toast'] as const) events.on(name as any, (detail: any) => heard.push({ name, detail }))
  const wave = (x: number, z: number, time: number) => Math.sin(x * 0.05 + time * 0.9) * 0.5 + Math.sin(z * 0.07 - time * 1.1) * 0.35
  const world: any = {
    engine: {
      ctx: { assets: { json: async (path: string) => JSON.parse(file(path).toString()), binary: async (path: string) => new Uint8Array(file(path)) }, quality: { tier }, camera, events, ground, car: state },
      water: { height: wave },
      maps: { heightAt: () => float(0) }
    },
    physics,
    vehicle,
    rig: { kick() {} },
    ui: { settings: { reduced: false } },
    audio: { play: (name: string) => sounds.push(name) },
    blast: { show: quiet() },
    weather: null,
    progress: { confetti() {} },
    regions: { data: new Map([['costa', JSON.parse(file('biomes/costa.json').toString())]]) },
    wings: { beasts: { flock, met: null as any, meet(fleet: any) { this.met = fleet } } },
    parts: []
  }
  const before = { bodies: physics.world.bodies.len(), colliders: physics.world.colliders.len() }
  const hunt = await Hunt.create(world, seed)
  const look = new Vector3()
  let clock = 0
  const step = (dt = 1 / 60, eye: { x: number; y: number; z: number } | null = null, real = true) => {
    clock += dt
    if (real) physics.update(dt)
    flock.step(dt, clock)
    if (eye) camera.position.set(eye.x, eye.y, eye.z)
    else {
      camera.position.set(state.position.x + 6, state.position.y + 5, state.position.z + 9)
      camera.lookAt(look.copy(state.position as any))
    }
    camera.updateMatrixWorld()
    hunt.update({ dt, time: clock, frame: 0 } as any)
  }
  const put = (x: number, y: number, z: number, yaw = 0, speed = 0) => vehicle.respawn({ x, y, z, yaw, speed } as any)
  const pilot = (points: number[][], { speed = 9, reach = 3.4, gain = 2.4, seconds = 40, eye = null as any, each = null as null | (() => boolean | void) } = {}) => {
    let leg = 0
    for (let i = 0; i < seconds * 60; i++) {
      const { x, z } = state.position
      while (leg < points.length && Math.hypot(points[leg][0] - x, points[leg][1] - z) < reach) leg++
      if (leg >= points.length || each?.()) return { leg, seconds: i / 60 }
      const { forward } = state as any
      const wish = Math.atan2(-(points[leg][0] - x), -(points[leg][1] - z))
      const own = Math.atan2(-forward.x, -forward.z)
      const off = Math.atan2(Math.sin(wish - own), Math.cos(wish - own))
      const slow = points[leg][2] ?? speed
      vehicle.setInput({ throttle: state.speed < slow ? 1 : 0, brake: state.speed > slow + 3 ? 0.7 : 0, steer: Math.max(-1, Math.min(1, -off * gain)), handbrake: 0, boost: false } as any)
      step(1 / 60, eye)
    }
    return { leg, seconds }
  }
  const idle = () => vehicle.setInput({ throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false } as any)
  const count = () => ({ bodies: physics.world.bodies.len(), colliders: physics.world.colliders.len() })
  return { island, world, hunt, flock, sounds, heard, step, put, pilot, idle, before, count, camera, state, vehicle, physics, ground, get clock() { return clock } }
}
