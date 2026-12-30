import { Vector3, type Group, type Object3D } from 'three/webgpu'
import type { World } from '../world/world'
import { PACE } from '../physics/pace'
import { Bits } from './bits'
import { Crowd, type CrowdOptions } from './crowd'
import { Marks, type Mark } from './marks'
import { Models } from './models'
import { Path, blankStep, stretch, type Lane, type Triple } from './path'
import { gapToCar } from './reach'
import type { Tone } from './tones'
import { Voice } from './voice'
import places from '@shared/happenings.json'

const DOWN = { x: 0, y: -1, z: 0 }
const SPOKES = 14
const SIDES = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]
const SIDEWAYS = [0, 1, -1]

export class Kit {
  readonly world: World
  readonly root: Group
  readonly bits: Bits
  readonly marks: Marks
  readonly voice: Voice
  readonly models: Models
  readonly lanes: Lane[] = []
  readonly roads: Lane[] = []
  readonly normal = new Vector3()
  readonly flow = new Vector3()
  pace = 0
  calm = false
  #from = { x: 0, y: 0, z: 0 }
  #waves: { mark: Mark; age: number; size: number }[] = []
  #aim = new Vector3()
  #push = { x: 0, y: 0, z: 0 }
  #ray = { x: 0, y: 0, z: 0 }
  #middle = new Vector3()
  #start = new Vector3()

  constructor(world: World, root: Group) {
    this.world = world
    this.root = root
    const { ctx, layout } = world.engine
    this.bits = new Bits(ctx, this.enter)
    this.marks = new Marks(world.engine)
    this.voice = new Voice(world)
    this.models = new Models(ctx)
    for (const [name, road] of Object.entries(layout.roads)) this.roads.push({ name, path: new Path(road.points) })
    this.lanes.push(...this.roads)
    for (const { name, points } of places.lines) this.lanes.push({ name, path: new Path(points as unknown as Triple[]) })
  }

  get ctx() {
    return this.world.engine.ctx
  }

  get car() {
    return this.ctx.car
  }

  enter = async (object: Object3D) => {
    await this.world.engine.warm(object)
    this.root.add(object)
  }

  cast(name: string, count: number, options: CrowdOptions = { shadow: true }) {
    return new Crowd(name, this.models.get(name), this.models.paint, count, options)
  }

  fling(x: number, y: number, z: number, spin = 0) {
    const { body } = this.world.vehicle
    if (this.world.vehicle.wrecked) return
    this.#push.x = x
    this.#push.y = y
    this.#push.z = z
    body.setLinvel(this.#push, true)
    if (!spin) return
    this.#push.x = 0.4 * spin
    this.#push.y = spin
    this.#push.z = 0.3 * spin
    body.setAngvel(this.#push, true)
  }

  nudge(x: number, y: number, z: number) {
    const { body } = this.world.vehicle
    const v = body.linvel()
    this.#push.x = v.x + x
    this.#push.y = v.y + y
    this.#push.z = v.z + z
    body.setLinvel(this.#push, true)
  }

  gap(x: number, y: number, z: number) {
    return gapToCar(this.car, x, y, z)
  }

  away(x: number, z: number) {
    const { position } = this.car
    return Math.hypot(position.x - x, position.z - z)
  }

  shake(force: number, x = this.car.position.x, z = this.car.position.z) {
    if (this.calm) return
    const near = 1 - Math.min(1, this.away(x, z) / 60)
    if (near > 0) this.world.rig.kick(force * near)
  }

  floor(x: number, z: number, above = 5) {
    const base = this.ctx.ground.height(x, z)
    const from = this.#from
    from.x = x
    from.z = z
    from.y = Math.max(base, this.car.position.y) + above
    const hit = this.world.physics.raycast(from, DOWN, from.y - base + 2, 'solid')
    return hit ? Math.max(base, hit.point.y) : base
  }

  free(x: number, z: number, radius = 1.6, above = 7) {
    const { ground } = this.ctx
    const base = ground.height(x, z)
    if (ground.water(x, z) > base + 0.1 || ground.normal(x, z, this.normal).y < 0.84) return NaN
    const from = this.#from
    let top = base
    for (const [dx, dz] of SIDES) {
      from.x = x + dx * radius
      from.z = z + dz * radius
      const earth = ground.height(from.x, from.z)
      from.y = earth + above
      const hit = this.world.physics.raycast(from, DOWN, above + 1, 'solid')
      if (!hit) continue
      if (hit.point.y - earth > 0.55) return NaN
      if (!dx && !dz) top = Math.max(base, hit.point.y)
    }
    return top
  }

  sees(from: Vector3, x: number, y: number, z: number) {
    const eye = this.#from
    const ray = this.#ray
    eye.x = from.x
    eye.y = from.y + 0.9
    eye.z = from.z
    ray.x = x - from.x
    ray.y = y - from.y
    ray.z = z - from.z
    const long = Math.hypot(ray.x, ray.y, ray.z)
    if (long < 0.1) return true
    ray.x /= long
    ray.y /= long
    ray.z /= long
    return !this.world.physics.raycast(eye, ray, long, 'solid')
  }

  lane(from: { x: number; y: number; z: number }, x: number, y: number, z: number, half = 1.3) {
    const dx = x - from.x
    const dz = z - from.z
    const long = Math.hypot(dx, dz) || 1
    const ox = (-dz / long) * half
    const oz = (dx / long) * half
    return SIDEWAYS.every((side) => this.sees(this.#start.set(from.x + ox * side, from.y, from.z + oz * side), x + ox * side, y, z + oz * side))
  }

  #openness(middle: Vector3, reach: number) {
    let open = 0
    for (let i = 0; i < SPOKES; i++) {
      const angle = (i / SPOKES) * Math.PI * 2
      const far = reach * (i % 2 ? 1 : 0.6)
      const x = middle.x + Math.cos(angle) * far
      const z = middle.z + Math.sin(angle) * far
      const y = this.free(x, z, 1.7, 9)
      if (!Number.isNaN(y) && Math.abs(y - middle.y) < 2.5 && this.sees(middle, x, y, z)) open++
    }
    return open / SPOKES
  }

  plain(near: number, far: number, reach: number, out: Vector3) {
    let best = 0
    for (let i = 0; i < 12 && best < 0.92; i++) {
      if (!this.ahead(near, far, 0.6 + i * 0.2, 3.4, this.#middle, 6)) continue
      const share = this.#openness(this.#middle, reach)
      if (share <= best) continue
      best = share
      out.copy(this.#middle)
    }
    return best
  }

  road(lead: number, length: number, least: number, far: number): Path | null {
    const { position, forward } = this.car
    const step = blankStep()
    const { ground } = this.ctx
    const near = this.roads.map(({ path }) => ({ path, ...path.nearest(position.x, position.z) })).filter(({ gap }) => gap < far)
    for (const { path, at } of near.sort((a, b) => a.gap - b.gap)) {
      for (const way of [1, -1]) {
        const run = stretch(path, at, forward.x * way, forward.z * way, lead, length)
        if (!run) continue
        let open = 0
        while (open < run.length) {
          run.sample(open, step)
          if (ground.height(step.x, step.z) - step.y > 1.5) break
          open += 3
        }
        const long = Math.min(run.length, open - 6)
        if (long >= least) return long < run.length ? run.slice(0, long) : run
      }
    }
    return null
  }

  ahead(near: number, far: number, spread: number, radius: number, out: Vector3, tries = 14) {
    const { position, forward } = this.car
    const { flow } = this
    const heading = this.pace > 1.5 ? Math.atan2(flow.x, flow.z) : Math.atan2(forward.x, forward.z)
    for (let i = 0; i < tries; i++) {
      const open = spread + (i / tries) * (Math.PI - spread)
      const angle = heading + (Math.random() * 2 - 1) * open
      const reach = near + Math.random() * (far - near)
      const x = position.x + Math.sin(angle) * reach
      const z = position.z + Math.cos(angle) * reach
      const y = this.free(x, z, radius)
      if (Number.isNaN(y) || Math.abs(y - position.y) > 9) continue
      out.set(x, y, z)
      return true
    }
    return false
  }

  confetti(x: number, y: number, z: number, power = 1) {
    this.world.progress?.confetti(this.#aim.set(x, y, z), this.calm ? power * 0.4 : power)
  }

  wave(x: number, y: number, z: number, size: number, color: Tone) {
    const mark = this.marks.take()
    if (!mark) return
    mark.set({ x, y, z, radius: 0.5, color, alpha: 0.9 })
    this.#waves.push({ mark, age: 0, size })
  }

  #ripple(dt: number) {
    for (let i = this.#waves.length - 1; i >= 0; i--) {
      const wave = this.#waves[i]
      wave.age += dt
      const k = wave.age / 0.45
      if (k >= 1) {
        wave.mark.free()
        this.#waves.splice(i, 1)
        continue
      }
      wave.mark.radius = 0.5 + (wave.size - 0.5) * (1 - (1 - k) ** 3)
      wave.mark.alpha = 0.9 * (1 - k * k)
    }
  }

  sense() {
    this.flow.copy(this.car.velocity).divideScalar(PACE)
    this.pace = Math.hypot(this.flow.x, this.flow.z)
  }

  step(dt: number) {
    this.bits.share = this.calm ? 0.4 : 1
    this.#ripple(dt)
    this.bits.step(dt)
    this.marks.step(dt)
  }
}
