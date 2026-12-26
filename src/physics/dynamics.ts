import type { RigidBody, World } from '@dimforge/rapier3d-compat'
import type { Ground, ImpactKind } from '../types.ts'
import { BodyState } from './body.ts'
import { GROUPS } from './groups.ts'
import { quat, unit, vec, type Vec } from './math.ts'
import { PACE } from './pace.ts'
import { FAR, NEAR } from './scope.ts'
import { describeShape, extentOf, rotationOf, type DynamicSpec, type Rapier } from './shapes.ts'
import type { Hull, Water } from './water.ts'

export interface SyncTarget {
  handles: ArrayLike<number>
  positions?: Float32Array
  quaternions?: Float32Array
  matrices?: ArrayLike<number> & { [index: number]: number }
  scales?: ArrayLike<number>
  seen?: number
}

const POSE = 7
const HEAVY_FROM = 120
const NEAR_WATER = 64
const LOST = 170
const STIRRED = 0.64
const PLUNGE = 1.4
const LOUDEST = 0.3
const NEAR_BLAST = 1.4
const LUMP = 900
const TOY = 60
const DENSE = 0.42
const TOSS_FROM = 6
const TOSS_AGAIN = 0.45
const HIGHEST = 2.8
const GRAVITY = 9.81
const SINK: Record<ImpactKind, number> = { wood: 0.55, plastic: 0.3, ball: 0.2, snow: 0.85, soft: 0.5, metal: 2.4, stone: 2.6, sand: 2.4, glass: 2.4 }

const toy = (mass: number) => (mass <= TOY ? mass : TOY + (mass - TOY) * DENSE)

const grow = <T extends Float32Array | Uint32Array | Uint8Array | Int32Array>(old: T, size: number): T => {
  const next = new (old.constructor as any)(size) as T
  next.set(old as any)
  return next
}

export class Dynamics {
  count = 0
  pose = new Float32Array(0)
  masses = new Float32Array(0)
  kinds: ImpactKind[] = []
  ids: string[] = []
  bodies: RigidBody[] = []
  #R: Rapier
  #world: World
  #ground: Ground
  #focus: Vec
  #home = new Float32Array(0)
  #before = new Float32Array(0)
  #after = new Float32Array(0)
  #stamp = new Uint32Array(0)
  #live = new Uint8Array(0)
  #drowsy = new Uint8Array(0)
  #tossed = new Float32Array(0)
  #wet = new Uint8Array(0)
  #hidden = new Uint8Array(0)
  #away = new Uint8Array(0)
  #list = new Int32Array(0)
  awake = 0
  stray = false
  #listed = 0
  #sleepy: boolean[] = []
  #hulls: Hull[] = []
  #index = new Map<string, number>()
  #byBody = new Map<number, number>()
  #frame = 1
  #napping: number[] = []
  #cursor = 0
  #state = new BodyState()
  #v = vec()
  #q = quat()
  #still = vec()
  #spin = vec()

  constructor(R: Rapier, world: World, ground: Ground, focus: Vec) {
    this.#R = R
    this.#world = world
    this.#ground = ground
    this.#focus = focus
  }

  add(list: DynamicSpec[], register: (collider: number, index: number) => void): number[] {
    const R = this.#R
    this.#reserve(this.count + list.length)
    return list.map((spec) => {
      const index = this.count++
      const turn = rotationOf(spec, this.#q)
      const asleep = spec.sleeping !== false
      const mass = toy(spec.mass)
      const body = this.#world.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(spec.at[0], spec.at[1], spec.at[2])
          .setRotation(turn)
          .setSleeping(asleep)
          .setAngularDamping(spec.damping ?? (spec.shape === 'ball' ? 0.35 : 0.1))
          .setLinearDamping(0.08)
          .setCcdEnabled(true)
      )
      const parts = spec.parts ?? [spec as DynamicSpec & { shape: 'box' }]
      const extent = [0, 0, 0]
      for (const part of parts) {
        const placed = part !== (spec as unknown)
        const desc = describeShape(R, part, true)
          .setMass(mass / parts.length)
          .setFriction(spec.friction ?? 0.7)
          .setRestitution(spec.restitution ?? 0.18)
          .setRestitutionCombineRule(R.CoefficientCombineRule.Max)
          .setCollisionGroups(spec.mass >= HEAVY_FROM ? GROUPS.heavy : GROUPS.light)
          .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS)
          .setContactForceEventThreshold(mass * 40 + 8)
        const at = placed ? part.at : undefined
        if (at) desc.setTranslation(at[0], at[1], at[2])
        if (placed) desc.setRotation(rotationOf(part, quat()))
        register(this.#world.createCollider(desc, body).handle, index)
        const size = extentOf(part)
        for (let axis = 0; axis < 3; axis++) extent[axis] = Math.max(extent[axis], size[axis] + Math.abs(at?.[axis] ?? 0))
      }
      const seat = index * POSE
      this.#home.set([spec.at[0], spec.at[1], spec.at[2], turn.x, turn.y, turn.z, turn.w], seat)
      this.#place(index, this.#home)
      this.masses[index] = mass
      this.kinds.push(spec.impact)
      this.ids.push(spec.id)
      this.bodies.push(body)
      this.stray = true
      body.setEnabled = (on) => {
        this.#hidden[index] = on ? 0 : 1
        this.#away[index] = 0
        this.stray = true
        this.#turn(index, on)
      }
      this.#sleepy.push(asleep)
      if (asleep) this.#doze(index)
      this.#hulls.push(this.#hull(extent, spec, mass))
      this.#index.set(spec.id, index)
      this.#byBody.set(body.handle, index)
      return index
    })
  }

  find(id: string | number) {
    return typeof id === 'number' ? id : (this.#index.get(id) ?? -1)
  }

  lull() {
    if (!this.#napping.length) return
    let kept = 0
    for (const index of this.#napping) {
      if (!this.#drowsy[index]) continue
      const body = this.bodies[index]
      const { x, y, z } = body.linvel(this.#v)
      if (x * x + y * y + z * z > STIRRED) {
        this.#drowsy[index] = 0
        continue
      }
      body.sleep()
      if (--this.#drowsy[index]) this.#napping[kept++] = index
    }
    this.#napping.length = kept
  }

  dozing(index: number) {
    return this.#drowsy[index] > 0
  }

  off(index: number) {
    return this.#hidden[index] > 0
  }

  follow(x: number, z: number) {
    this.stray = false
    for (let index = 0; index < this.count; index++) {
      if (this.#hidden[index]) continue
      const s = index * POSE
      const dx = this.#after[s] - x
      const dz = this.#after[s + 2] - z
      const gap = dx * dx + dz * dz
      if (this.#away[index]) {
        if (gap < NEAR * NEAR) this.#fetch(index)
        continue
      }
      if (gap < FAR * FAR) continue
      if (!this.bodies[index].isSleeping() && !(this.#live[index] && gap > LOST * LOST)) {
        this.stray = true
        continue
      }
      this.#away[index] = 1
      this.#turn(index, false)
    }
  }

  scan() {
    this.#world.islands.forEachActiveRigidBodyHandle(this.#wake)
  }

  float(water: Water, dt: number, splash: (force: number, at: Vec) => void) {
    const v = this.#v
    for (let i = 0; i < this.#listed; i++) {
      const index = this.#list[i]
      const body = this.bodies[index]
      const seat = index * POSE
      const x = this.#after[seat]
      const z = this.#after[seat + 2]
      const level = water.still(x, z)
      if (level < -1e6 || body.isSleeping()) continue
      const hull = this.#hulls[index]
      body.translation(v)
      if (v.y > level + hull.reach * 5 + 0.5) {
        this.#wet[index] = 0
        continue
      }
      this.#state.read(body)
      if (water.float(this.#state, hull) <= 0) continue
      this.#state.apply(body, dt)
      if (this.#wet[index]) continue
      this.#wet[index] = 1
      const fall = -this.#state.velocity.y * PACE
      if (fall < PLUNGE) continue
      v.y = level
      splash(Math.min(LOUDEST, fall * Math.cbrt(hull.mass) * 0.013), v)
    }
  }

  prepare(fresh: boolean) {
    for (let i = 0; i < this.#listed; i++) {
      const index = this.#list[i]
      if (fresh) this.#read(index, this.#before)
      else for (let k = index * POSE, end = k + POSE; k < end; k++) this.#before[k] = this.#after[k]
    }
  }

  finish() {
    this.scan()
    for (let i = 0; i < this.#listed; i++) this.#read(this.#list[i], this.#after)
  }

  interpolate(alpha: number) {
    this.#frame++
    const { pose } = this
    const before = this.#before
    const after = this.#after
    let kept = 0
    for (let i = 0; i < this.#listed; i++) {
      const index = this.#list[i]
      const s = index * POSE
      const rests = this.#hidden[index] > 0 || this.#away[index] > 0 || this.bodies[index].isSleeping()
      const t = rests ? 1 : alpha
      for (let k = 0; k < 3; k++) pose[s + k] = before[s + k] + (after[s + k] - before[s + k]) * t
      const dot = before[s + 3] * after[s + 3] + before[s + 4] * after[s + 4] + before[s + 5] * after[s + 5] + before[s + 6] * after[s + 6]
      const sign = dot < 0 ? -1 : 1
      const x = before[s + 3] * sign * (1 - t) + after[s + 3] * t
      const y = before[s + 4] * sign * (1 - t) + after[s + 4] * t
      const z = before[s + 5] * sign * (1 - t) + after[s + 5] * t
      const w = before[s + 6] * sign * (1 - t) + after[s + 6] * t
      const length = Math.sqrt(x * x + y * y + z * z + w * w) || 1
      pose[s + 3] = x / length
      pose[s + 4] = y / length
      pose[s + 5] = z / length
      pose[s + 6] = w / length
      this.#stamp[index] = this.#frame
      if (rests) {
        for (let k = s; k < s + POSE; k++) before[k] = after[k]
        this.#live[index] = 0
      } else this.#list[kept++] = index
    }
    this.#listed = this.awake = kept
  }

  patrol(water: Water, checks = 10) {
    for (let n = Math.min(checks, this.count); n > 0; n--) {
      const index = (this.#cursor = (this.#cursor + 1) % this.count)
      if (this.#hidden[index] || this.#away[index]) continue
      const s = index * POSE
      const x = this.#after[s]
      const y = this.#after[s + 1]
      const z = this.#after[s + 2]
      const body = this.bodies[index]
      if (!Number.isFinite(x + y + z) || y < -200 || y < this.#ground.height(x, z) - 2.5) {
        this.restore(index)
        continue
      }
      const level = water.still(x, z)
      if (level < -1e6 || y > level + this.#hulls[index].reach * 2) continue
      const dx = x - this.#focus.x
      const dz = z - this.#focus.z
      const near = dx * dx + dz * dz < NEAR_WATER * NEAR_WATER
      if (near && body.isSleeping() && this.#hulls[index].volume * 1000 > this.masses[index]) body.wakeUp()
      else if (!near && !body.isSleeping()) body.sleep()
    }
  }

  sync(target: SyncTarget) {
    const { handles, positions, quaternions, matrices, scales } = target
    const seen = target.seen ?? 0
    target.seen = this.#frame
    let moved = 0
    for (let i = 0; i < handles.length; i++) {
      const index = handles[i]
      if (seen && this.#stamp[index] <= seen) continue
      moved++
      const s = index * POSE
      const pose = this.pose
      if (positions) for (let k = 0; k < 3; k++) positions[i * 3 + k] = pose[s + k]
      if (quaternions) for (let k = 0; k < 4; k++) quaternions[i * 4 + k] = pose[s + 3 + k]
      if (matrices) {
        const x = pose[s + 3]
        const y = pose[s + 4]
        const z = pose[s + 5]
        const w = pose[s + 6]
        const uniform = scales ? scales.length === handles.length : false
        const sx = scales ? scales[uniform ? i : i * 3] : 1
        const sy = scales ? scales[uniform ? i : i * 3 + 1] : 1
        const sz = scales ? scales[uniform ? i : i * 3 + 2] : 1
        const m = i * 16
        matrices[m] = (1 - 2 * (y * y + z * z)) * sx
        matrices[m + 1] = 2 * (x * y + z * w) * sx
        matrices[m + 2] = 2 * (x * z - y * w) * sx
        matrices[m + 3] = 0
        matrices[m + 4] = 2 * (x * y - z * w) * sy
        matrices[m + 5] = (1 - 2 * (x * x + z * z)) * sy
        matrices[m + 6] = 2 * (y * z + x * w) * sy
        matrices[m + 7] = 0
        matrices[m + 8] = 2 * (x * z + y * w) * sz
        matrices[m + 9] = 2 * (y * z - x * w) * sz
        matrices[m + 10] = (1 - 2 * (x * x + y * y)) * sz
        matrices[m + 11] = 0
        matrices[m + 12] = pose[s]
        matrices[m + 13] = pose[s + 1]
        matrices[m + 14] = pose[s + 2]
        matrices[m + 15] = 1
      }
    }
    return moved
  }

  kick(index: number, impulse: Vec) {
    const body = this.bodies[index]
    if (!body) return
    if (this.#away[index]) this.#fetch(index)
    this.#drowsy[index] = 0
    body.applyImpulse(impulse, true)
  }

  blast(at: Vec, radius: number, power: number) {
    const near = Math.min(NEAR_BLAST, radius * 0.3)
    const v = this.#v
    const spin = this.#spin
    for (let index = 0; index < this.bodies.length; index++) {
      const s = index * POSE
      const dx = this.#after[s] - at.x
      const dz = this.#after[s + 2] - at.z
      const away = Math.sqrt(dx * dx + dz * dz)
      if (away >= radius || Math.abs(this.#after[s + 1] - at.y) > radius) continue
      const mass = this.masses[index]
      const body = this.bodies[index]
      const kick = power * unit((radius - away) / (radius - near)) * (mass > LUMP ? Math.max(0.45, (LUMP / mass) ** 0.35) : 1)
      if (kick < 0.2 || this.#hidden[index]) continue
      if (this.#away[index]) this.#fetch(index)
      const flat = Math.max(away, 0.05)
      const x = away < 0.05 ? 0 : dx / flat
      const z = away < 0.05 ? 0 : dz / flat
      const twist = ((index * 7919) % 13) / 6.5 - 1
      const tumble = Math.min(7, (kick * 0.9) / Math.max(0.4, this.#hulls[index].reach * 2))
      this.#drowsy[index] = 0
      body.linvel(v)
      v.x += x * kick * 0.447
      v.y = Math.max(0, v.y) + kick * 0.894
      v.z += z * kick * 0.447
      body.angvel(spin)
      spin.x += (z + twist * 0.4) * tumble
      spin.y += twist * tumble * 0.7
      spin.z += (twist * 0.4 - x) * tumble
      body.setLinvel(v, true)
      body.setAngvel(spin, true)
    }
  }

  toss(index: number, time: number) {
    if (time < this.#tossed[index]) return
    const body = this.bodies[index]
    const v = body.linvel(this.#v)
    const flat = Math.sqrt(v.x * v.x + v.z * v.z)
    const over = flat * PACE - TOSS_FROM
    if (over <= 0) return
    this.#tossed[index] = time + TOSS_AGAIN
    const light = Math.min(1, 34 / this.masses[index]) ** 0.6
    const dice = ((index * 7919 + Math.floor(time * 60)) % 17) / 17
    const lift = Math.sqrt(2 * GRAVITY * Math.min(HIGHEST, over * 0.06) * (0.4 + dice) * light)
    if (v.y < lift) v.y = lift
    const spin = body.angvel(this.#spin)
    const tumble = Math.min(5, over * 0.2) * light * (0.6 + dice * 0.8)
    spin.x += (v.z / flat) * tumble
    spin.y += (dice - 0.5) * tumble * 1.6
    spin.z -= (v.x / flat) * tumble
    body.setLinvel(v, true)
    body.setAngvel(spin, true)
  }

  strayed(index: number) {
    const s = index * POSE
    const x = this.#after[s] - this.#home[s]
    const y = this.#after[s + 1] - this.#home[s + 1]
    const z = this.#after[s + 2] - this.#home[s + 2]
    return Math.sqrt(x * x + y * y + z * z)
  }

  moved(index: number) {
    const s = index * POSE
    let dot = 0
    for (let k = 3; k < POSE; k++) dot += this.#after[s + k] * this.#home[s + k]
    return this.strayed(index) > 0.02 || Math.abs(dot) < 0.9995
  }

  clearOf(index: number, distance: number) {
    const s = index * POSE
    const far = (array: Float32Array) => {
      const x = array[s] - this.#focus.x
      const z = array[s + 2] - this.#focus.z
      return x * x + z * z > distance * distance
    }
    return far(this.#home) && far(this.#after)
  }

  restore(index: number) {
    const body = this.bodies[index]
    if (!body) return
    const s = index * POSE
    const home = this.#home
    this.#v.x = home[s]
    this.#v.y = home[s + 1]
    this.#v.z = home[s + 2]
    this.#q.x = home[s + 3]
    this.#q.y = home[s + 4]
    this.#q.z = home[s + 5]
    this.#q.w = home[s + 6]
    body.setTranslation(this.#v, true)
    body.setRotation(this.#q, true)
    body.setLinvel(this.#still, true)
    body.setAngvel(this.#still, true)
    if (this.#sleepy[index]) this.#doze(index)
    this.#place(index, home)
    this.#stamp[index] = this.#frame + 1
  }

  #doze(index: number) {
    this.bodies[index].sleep()
    if (!this.#drowsy[index]) this.#napping.push(index)
    this.#drowsy[index] = 2
  }

  #turn(index: number, on: boolean) {
    const body = this.bodies[index]
    Object.getPrototypeOf(body).setEnabled.call(body, on)
  }

  #fetch(index: number) {
    this.#away[index] = 0
    this.#turn(index, true)
    if (this.bodies[index].isSleeping()) this.#doze(index)
  }

  #place(index: number, from: Float32Array) {
    const s = index * POSE
    for (let k = s; k < s + POSE; k++) this.#before[k] = this.#after[k] = this.pose[k] = from[k]
    this.#stamp[index] = this.#frame
  }

  #wake = (handle: number) => {
    const index = this.#byBody.get(handle)
    if (index === undefined || this.#live[index]) return
    this.#live[index] = 1
    this.#list[this.#listed++] = index
  }

  #read(index: number, out: Float32Array) {
    const body = this.bodies[index]
    const s = index * POSE
    const v = body.translation(this.#v)
    const q = body.rotation(this.#q)
    out[s] = v.x
    out[s + 1] = v.y
    out[s + 2] = v.z
    out[s + 3] = q.x
    out[s + 4] = q.y
    out[s + 5] = q.z
    out[s + 6] = q.w
  }

  #hull(extent: number[], spec: DynamicSpec, mass: number): Hull {
    const [hx, hy, hz] = extent
    const points = new Float32Array(24)
    for (let i = 0; i < 8; i++) points.set([(i & 1 ? 0.55 : -0.55) * hx, (i & 2 ? 0.5 : -0.5) * hy, (i & 4 ? 0.55 : -0.55) * hz], i * 3)
    const ratio = spec.sinkRatio ?? SINK[spec.impact]
    return { points, reach: Math.max(0.05, Math.cbrt(hx * hy * hz) * 0.5), volume: mass / (1000 * ratio), mass, drag: 1.5 }
  }

  #reserve(size: number) {
    if (size * POSE <= this.pose.length) return
    const room = Math.max(size, 64, Math.ceil((this.pose.length / POSE) * 1.6))
    this.pose = grow(this.pose, room * POSE)
    this.#home = grow(this.#home, room * POSE)
    this.#before = grow(this.#before, room * POSE)
    this.#after = grow(this.#after, room * POSE)
    this.masses = grow(this.masses, room)
    this.#stamp = grow(this.#stamp, room)
    this.#live = grow(this.#live, room)
    this.#drowsy = grow(this.#drowsy, room)
    this.#tossed = grow(this.#tossed, room)
    this.#wet = grow(this.#wet, room)
    this.#hidden = grow(this.#hidden, room)
    this.#away = grow(this.#away, room)
    this.#list = grow(this.#list, room)
  }
}
