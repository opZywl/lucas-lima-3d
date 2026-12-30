import type { RigidBody, World } from '@dimforge/rapier3d-compat'
import type { Ground, ImpactKind } from '../types.ts'
import { BodyState } from './body.ts'
import { GROUPS } from './groups.ts'
import { grow, quat, unit, vec, type Vec } from './math.ts'
import { PACE } from './pace.ts'
import { FAR, NEAR } from './scope.ts'
import { describeShape, extentOf, rotationOf, sizeOf, spanOf, type DynamicSpec, type Rapier } from './shapes.ts'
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
const WAIST = 1.05
const NEAR_WATER = 64
const LOST = 170
const STIRRED = 0.64
const PLUNGE = 1.4
const LOUDEST = 0.3
const NEAR_BLAST = 1.4
const WHIRL = 3
const LUMP = 900
const TOY = 60
const DENSE = 0.42
const LIVELY = 0.3
const TOSS_FROM = 6
const TOSS_AGAIN = 0.45
const POP = 0.03
const BURST_FROM = 30
const BURST = 0.0036
const HIGHEST = 3.2
const ASLEEP = 1
const ADRIFT = 2
const ALONG_X = 1
const ALONG_Z = 2
const UPRIGHT = 0.97
const TOPPLE = 1.4
const SHOVED = 0.4
const CLOSE = 5
const PASSED = 0.42
const GRAVITY = 9.81
const SLIM = 1.7
const THIN = 2.5
const PIN = 20
const KNOCK = 2
const SKITTLE = 1.35
const CROWN = 0.6
const SCATTER = 0.2
const SPLIT = 0.3
const TOUCH = 0.15
const WIDEST = 12
const MOST = 48
const ASTRAY = 0.5
const HUSH = 40
const ON = 1
const BUSY = 2
const SINK: Record<ImpactKind, number> = { wood: 0.55, plastic: 0.3, ball: 0.2, snow: 0.85, soft: 0.5, metal: 2.4, stone: 2.6, sand: 2.4, glass: 2.4 }

const tipping = (height: number, width: number) => {
  const reach = Math.hypot(height, width) / 2
  return (Math.sqrt(1.5 * GRAVITY * (reach - height / 2)) / reach) * SKITTLE
}

const toy = (mass: number) => (mass <= TOY ? mass : TOY + (mass - TOY) * DENSE)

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
  #thin = new Uint8Array(0)
  #tip = new Float32Array(0)
  #girth = new Float32Array(0)
  #tall = new Float32Array(0)
  #pile = new Int32Array(0)
  #next = new Int32Array(0)
  #crowd = new Int32Array(0)
  #span = new Float32Array(0)
  #most = new Float32Array(0)
  #stances = new Uint8Array(0)
  #wet = new Uint8Array(0)
  #hidden = new Uint8Array(0)
  #away = new Uint8Array(0)
  #list = new Int32Array(0)
  #close = new Int32Array(0)
  awake = 0
  stray = false
  #listed = 0
  #closest = 0
  #sleepy: boolean[] = []
  #hulls: Hull[] = []
  #index = new Map<string, number>()
  #byBody = new Map<number, number>()
  #frame = 1
  #latest = 1
  #napping: number[] = []
  #cursor = 0
  #state = new BodyState()
  #v = vec()
  #q = quat()
  #still = vec()
  #spin = vec()

  get stirring() {
    return this.#listed > 0
  }

  constructor(R: Rapier, world: World, ground: Ground, focus: Vec) {
    this.#R = R
    this.#world = world
    this.#ground = ground
    this.#focus = focus
  }

  add(list: DynamicSpec[], register: (collider: number, index: number) => void): number[] {
    const R = this.#R
    const first = this.count
    this.#reserve(this.count + list.length)
    const made = list.map((spec) => {
      const index = this.count++
      const turn = rotationOf(spec, this.#q)
      const asleep = spec.sleeping !== false
      const mass = toy(spec.mass)
      const spring = spec.restitution ?? 0.18
      const parts = spec.parts ?? [spec as DynamicSpec & { shape: 'box' }]
      const extent = [0, 0, 0]
      const measure = spec.parts ? spanOf : extentOf
      const { height, width, foot } = sizeOf(parts, measure)
      const tall = height > width * THIN
      const skittle = !tall && mass <= PIN && height > width * SLIM
      const crown = skittle ? mass * CROWN : 0
      const make = R.RigidBodyDesc.dynamic()
        .setTranslation(spec.at[0], spec.at[1], spec.at[2])
        .setRotation(turn)
        .setSleeping(asleep)
        .setAngularDamping(spec.damping ?? (spec.shape === 'ball' ? 0.35 : 0.1))
        .setLinearDamping(0.08)
        .setCcdEnabled(true)
      if (skittle) {
        const round = crown * 0.4 * (width / 2) ** 2
        make.setAdditionalMassProperties(crown, vec(0, foot + height * 0.85, 0), vec(round, round, round), quat())
      }
      const body = this.#world.createRigidBody(make)
      for (const part of parts) {
        const placed = part !== (spec as unknown)
        const desc = describeShape(R, part, true)
          .setMass((mass - crown) / parts.length)
          .setFriction(spec.friction ?? 0.7)
          .setFrictionCombineRule(tall ? R.CoefficientCombineRule.Max : R.CoefficientCombineRule.Average)
          .setRestitution(spring)
          .setRestitutionCombineRule(spring < LIVELY ? R.CoefficientCombineRule.Min : R.CoefficientCombineRule.Max)
          .setCollisionGroups(spec.mass < HEAVY_FROM ? GROUPS.light : height > WAIST ? GROUPS.heavy : GROUPS.squat)
          .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS)
          .setContactForceEventThreshold(mass * 40 + 8)
        const at = placed ? part.at : undefined
        if (at) desc.setTranslation(at[0], at[1], at[2])
        if (placed) desc.setRotation(rotationOf(part, quat()))
        const collider = this.#world.createCollider(desc, body)
        collider.clearShapeCache()
        register(collider.handle, index)
        const size = measure(part)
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
      this.#girth[index] = Math.hypot(extent[0], extent[2])
      this.#tall[index] = extent[1]
      this.#thin[index] = tall ? (extent[0] < extent[2] ? ALONG_X : ALONG_Z) : 0
      this.#tip[index] = skittle ? tipping(height, width) : 0
      this.#index.set(spec.id, index)
      this.#byBody.set(body.handle, index)
      return index
    })
    this.#stack(first)
    return made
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
      const stirred = x * x + y * y + z * z > STIRRED
      if (!stirred) body.sleep()
      if (stirred || this.#drowsy[index] < 2) {
        this.#rouse(index)
        continue
      }
      this.#drowsy[index]--
      this.#napping[kept++] = index
    }
    this.#napping.length = kept
  }

  stirs(x: number, z: number, margin: number) {
    for (let i = 0; i < this.#listed; i++) if (this.#beside(this.#list[i], x, z, margin)) return true
    return false
  }

  rests(x: number, z: number, margin: number) {
    for (let i = 0; i < this.#closest; i++) if (this.#beside(this.#close[i], x, z, margin) && !this.#hidden[this.#close[i]]) return true
    return false
  }

  dozing(index: number) {
    return this.#drowsy[index] > 0
  }

  off(index: number) {
    return this.#hidden[index] > 0
  }

  follow(x: number, z: number) {
    this.stray = false
    this.#weigh(x, z)
    let close = 0
    for (let index = 0; index < this.count; index++) {
      if (this.#hidden[index]) continue
      const pile = this.#stacked(index) ? this.#pile[index] : -1
      const gap = pile < 0 ? this.#gap(index, x, z) : this.#most[pile]
      const stance = pile < 0 ? this.#stance(index, gap) : this.#stances[pile]
      const far = gap >= FAR
      if (gap < NEAR || stance & (far ? BUSY : ON)) {
        if (this.#away[index]) this.#fetch(index)
        else if (gap > HUSH && this.bodies[index].isSleeping()) this.#doze(index)
        if (far) this.stray = true
        this.#close[close++] = index
      } else if (!this.#away[index]) {
        this.#away[index] = this.bodies[index].isSleeping() ? ASLEEP : ADRIFT
        this.#turn(index, false)
      }
    }
    this.#closest = close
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
      this.#stamp[index] = this.#latest = this.#frame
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
      if (near && body.isSleeping() && this.moved(index) && this.#hulls[index].volume * 1000 > this.masses[index]) body.wakeUp()
      else if (!near && !body.isSleeping()) this.#doze(index)
    }
  }

  sync(target: SyncTarget) {
    const { handles, positions, quaternions, matrices, scales } = target
    const seen = target.seen ?? 0
    target.seen = this.#frame
    if (seen && this.#latest <= seen) return 0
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
    this.#rouse(index)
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
      const tumble = Math.min(WHIRL, (kick * 0.45) / Math.max(0.4, this.#hulls[index].reach * 2))
      this.#rouse(index)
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
    const rise = Math.min(HIGHEST, over * POP + Math.max(0, over - BURST_FROM) ** 2 * BURST)
    const lift = Math.sqrt(2 * GRAVITY * rise * (0.4 + dice) * light)
    const least = this.#tip[index] && this.#standing(index) ? this.#tip[index] : 0
    const hop = least ? Math.max(lift, Math.sqrt(2 * GRAVITY * SCATTER * (0.4 + dice))) : lift
    if (v.y < hop) v.y = hop
    if (least) {
      const aside = (((index * 31) % 9) / 8 - 0.5) * SPLIT
      const { x, z } = v
      v.x += z * aside
      v.z -= x * aside
    }
    const spin = body.angvel(this.#spin)
    const tumble = Math.max(least, Math.min(3.5, over * 0.13) * light * (0.6 + dice * 0.8))
    const way = least && spin.x * v.z < spin.z * v.x ? -tumble : tumble
    spin.x += (v.z / flat) * way
    spin.y += (dice - 0.5) * tumble * 1.6
    spin.z -= (v.x / flat) * way
    body.setLinvel(v, true)
    body.setAngvel(spin, true)
    if (over > BURST_FROM) this.#burst(index, time, Math.sqrt(2 * GRAVITY * rise), v.x * PASSED, v.z * PASSED)
  }

  lean(first: number, second: number) {
    if (this.#tip[first]) this.#nudge(first, second)
    if (this.#tip[second]) this.#nudge(second, first)
    if (!this.#thin[first] || !this.#thin[second]) return
    const one = this.#standing(first)
    const two = this.#standing(second)
    if (!one && !two) return
    if (one !== two) return this.#topple(one ? first : second, one ? second : first)
    const a = this.#paceOf(first)
    const b = this.#paceOf(second)
    if (Math.max(a, b) > SHOVED) this.#topple(a < b ? first : second, a < b ? second : first)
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
    if (!this.#clear(index, distance)) return false
    for (let other = this.#next[index]; other !== index; other = this.#next[other]) if (!this.#clear(other, distance)) return false
    return true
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
    if (this.#away[index]) this.#away[index] = this.#sleepy[index] ? ASLEEP : ADRIFT
    this.#place(index, home)
    this.#stamp[index] = this.#latest = this.#frame + 1
  }

  #clear(index: number, distance: number) {
    const far = distance * distance
    return this.#apart(this.#home, index) > far && this.#apart(this.#after, index) > far
  }

  #apart(from: Float32Array, index: number) {
    const x = from[index * POSE] - this.#focus.x
    const z = from[index * POSE + 2] - this.#focus.z
    return x * x + z * z
  }

  #paceOf(index: number) {
    const { x, z } = this.bodies[index].linvel(this.#v)
    return Math.sqrt(x * x + z * z)
  }

  #standing(index: number) {
    const { x, z } = this.bodies[index].rotation(this.#q)
    return 1 - 2 * (x * x + z * z) > UPRIGHT
  }

  #nudge(index: number, by: number) {
    if (this.#paceOf(by) < KNOCK || !this.#standing(index)) return
    const body = this.bodies[index]
    const v = this.bodies[by].translation(this.#v)
    const { x, z } = v
    body.translation(v)
    const dx = v.x - x
    const dz = v.z - z
    const gap = Math.sqrt(dx * dx + dz * dz)
    if (gap < 0.01) return
    const push = this.#tip[index] / gap
    const spin = body.angvel(this.#spin)
    if (spin.x * spin.x + spin.z * spin.z > this.#tip[index] ** 2) return
    spin.x += dz * push
    spin.z -= dx * push
    body.setAngvel(spin, true)
  }

  #topple(index: number, by: number) {
    const body = this.bodies[index]
    const v = body.translation(this.#v)
    const { x, z } = v
    const from = this.bodies[by].translation(v)
    const q = body.rotation(this.#q)
    const across = this.#thin[index] === ALONG_X
    let dx = across ? 1 - 2 * (q.y * q.y + q.z * q.z) : 2 * (q.x * q.z + q.y * q.w)
    let dz = across ? 2 * (q.x * q.z - q.y * q.w) : 1 - 2 * (q.x * q.x + q.y * q.y)
    if (dx * (x - from.x) + dz * (z - from.z) < 0) {
      dx = -dx
      dz = -dz
    }
    const spin = body.angvel(this.#spin)
    const missing = TOPPLE - (spin.x * dz - spin.z * dx)
    if (missing <= 0) return
    spin.x += dz * missing
    spin.z -= dx * missing
    body.setAngvel(spin, true)
  }

  #burst(from: number, time: number, lift: number, px: number, pz: number) {
    this.scan()
    const at = from * POSE
    const v = this.#v
    for (let i = 0; i < this.#listed; i++) {
      const index = this.#list[i]
      if (index === from || time < this.#tossed[index]) continue
      const s = index * POSE
      const x = this.#after[s] - this.#after[at]
      const y = this.#after[s + 1] - this.#after[at + 1]
      const z = this.#after[s + 2] - this.#after[at + 2]
      const near = 1 - Math.sqrt(x * x + y * y + z * z) / CLOSE
      if (near <= 0) continue
      this.#tossed[index] = time + TOSS_AGAIN
      const share = (0.6 + (((index * 7919) % 17) / 17) * 0.4) * Math.min(1, 34 / this.masses[index]) ** 0.2
      const body = this.bodies[index]
      body.linvel(v)
      v.x += px * share * near
      v.y = Math.max(v.y, lift * share * (0.4 + 0.75 * unit(y / 3)))
      v.z += pz * share * near
      body.setLinvel(v, true)
    }
  }

  #pin(index: number, held: boolean) {
    this.bodies[index].lockTranslations(held, false)
    this.bodies[index].lockRotations(held, false)
  }

  #rouse(index: number) {
    if (!this.#drowsy[index]) return
    this.#drowsy[index] = 0
    this.#pin(index, false)
  }

  #doze(index: number) {
    this.bodies[index].sleep()
    this.#pin(index, true)
    if (!this.#drowsy[index]) this.#napping.push(index)
    this.#drowsy[index] = 2
  }

  #turn(index: number, on: boolean) {
    const body = this.bodies[index]
    Object.getPrototypeOf(body).setEnabled.call(body, on)
  }

  #fetch(index: number) {
    const asleep = this.#away[index] === ASLEEP
    this.#away[index] = 0
    this.#turn(index, true)
    if (asleep) this.#doze(index)
  }

  #place(index: number, from: Float32Array) {
    const s = index * POSE
    for (let k = s; k < s + POSE; k++) this.#before[k] = this.#after[k] = this.pose[k] = from[k]
    this.#stamp[index] = this.#latest = this.#frame
  }

  #wake = (handle: number) => {
    const index = this.#byBody.get(handle)
    if (index === undefined) return
    if (!this.#drowsy[index] && this.bodies[index].isSleeping()) this.bodies[index].wakeUp()
    if (this.#live[index]) return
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

  #gap(index: number, x: number, z: number) {
    const dx = this.#after[index * POSE] - x
    const dz = this.#after[index * POSE + 2] - z
    return Math.sqrt(dx * dx + dz * dz) + this.#girth[index]
  }

  #stacked(index: number) {
    return this.#crowd[this.#pile[index]] > 1 && this.strayed(index) < ASTRAY
  }

  #stance(index: number, gap: number) {
    if (this.#away[index]) return 0
    return gap < FAR || this.bodies[index].isSleeping() || (this.#live[index] && gap > LOST) ? ON : ON | BUSY
  }

  #weigh(x: number, z: number) {
    this.#most.fill(0, 0, this.count)
    this.#stances.fill(0, 0, this.count)
    for (let index = 0; index < this.count; index++) {
      if (this.#hidden[index] || !this.#stacked(index)) continue
      const pile = this.#pile[index]
      const gap = this.#gap(index, x, z)
      this.#most[pile] = Math.max(this.#most[pile], gap)
      this.#stances[pile] |= this.#stance(index, gap)
    }
  }

  #stack(first: number) {
    const home = this.#home
    for (let index = first; index < this.count; index++) {
      const a = index * POSE
      this.#pile[index] = this.#next[index] = index
      this.#crowd[index] = 1
      this.#span.fill(home[a], index * 4, index * 4 + 2)
      this.#span.fill(home[a + 2], index * 4 + 2, index * 4 + 4)
      for (let other = 0; other < index; other++) {
        const b = other * POSE
        const reach = this.#girth[index] + this.#girth[other] + TOUCH
        if (Math.abs(home[a] - home[b]) > reach || Math.abs(home[a + 2] - home[b + 2]) > reach) continue
        if (Math.abs(home[a + 1] - home[b + 1]) > this.#tall[index] + this.#tall[other] + TOUCH) continue
        this.#join(this.#chief(index), this.#chief(other))
      }
    }
    for (let index = 0; index < this.count; index++) this.#pile[index] = this.#chief(index)
  }

  #chief(index: number) {
    while (this.#pile[index] !== index) index = this.#pile[index]
    return index
  }

  #join(a: number, b: number) {
    if (a === b || this.#crowd[a] + this.#crowd[b] > MOST) return
    const span = this.#span
    const [p, q] = [a * 4, b * 4]
    const left = Math.min(span[p], span[q])
    const right = Math.max(span[p + 1], span[q + 1])
    const back = Math.min(span[p + 2], span[q + 2])
    const front = Math.max(span[p + 3], span[q + 3])
    if (Math.hypot(right - left, front - back) > WIDEST) return
    this.#pile[a] = b
    this.#crowd[b] += this.#crowd[a]
    const after = this.#next[a]
    this.#next[a] = this.#next[b]
    this.#next[b] = after
    span[q] = left
    span[q + 1] = right
    span[q + 2] = back
    span[q + 3] = front
  }

  #beside(index: number, x: number, z: number, margin: number) {
    const reach = margin + this.#girth[index]
    const dx = this.#after[index * POSE] - x
    if (dx > reach || dx < -reach) return false
    const dz = this.#after[index * POSE + 2] - z
    return dx * dx + dz * dz < reach * reach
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
    this.#thin = grow(this.#thin, room)
    this.#tip = grow(this.#tip, room)
    this.#girth = grow(this.#girth, room)
    this.#tall = grow(this.#tall, room)
    this.#pile = grow(this.#pile, room)
    this.#next = grow(this.#next, room)
    this.#crowd = grow(this.#crowd, room)
    this.#span = grow(this.#span, room * 4)
    this.#most = grow(this.#most, room)
    this.#stances = grow(this.#stances, room)
    this.#wet = grow(this.#wet, room)
    this.#hidden = grow(this.#hidden, room)
    this.#away = grow(this.#away, room)
    this.#list = grow(this.#list, room)
    this.#close = grow(this.#close, room)
  }
}
