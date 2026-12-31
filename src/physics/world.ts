import type { Collider, Cuboid, EventQueue, RayColliderIntersection, World } from '@dimforge/rapier3d-compat'
import type { Events } from '../core/events.ts'
import type { GameEvents, Ground, ImpactKind, Surface } from '../types.ts'
import { Dynamics, type SyncTarget } from './dynamics.ts'
import { loadRapier, stepWorld } from './engine.ts'
import { GROUPS, RAYS, SLENDER, STATIC, TERRAIN, type RayFilter } from './groups.ts'
import { Impacts } from './impacts.ts'
import { quat, turnBy, unit, vec, type Quat, type Vec } from './math.ts'
import { PACE } from './pace.ts'
import { Scope } from './scope.ts'
import { boundsOf, describeShape, isSlender, rotationOf, type DynamicSpec, type Rapier, type StaticSpec } from './shapes.ts'
import { BOUNCE, FLOOR, SURFACES } from './surfaces.ts'
import { Walkers } from './walkers.ts'
import { Water, type Flow, type Waves } from './water.ts'

export type { DynamicPart, DynamicSpec, StaticSpec } from './shapes.ts'
export type { SyncTarget } from './dynamics.ts'
export type { RayFilter } from './groups.ts'
export type { Flow, Waves } from './water.ts'

export const STEP = 1 / 120
const LONGEST = STEP * 8
const CROWD = 28
const THIN = 20
const REPAY = 5
const LAZY = 1 / 45
const BRISK = 1 / 54
const NUDGE = 0.004
const GLANCE = 1e-6
const BESIDE = 5
const ORIGIN = [0, 0, 0]
const FIXED = STATIC | SLENDER

export interface PhysicsOptions {
  ground: Ground
  events: Events
}

export interface TerrainSpec {
  heights: Float32Array
  columns: number
  rows: number
  sizeX: number
  sizeZ: number
}

export interface RayHit {
  distance: number
  point: Vec
  normal: Vec
  surface: Surface
  dynamic: number
  collider: number
}

export interface PhysicsPart {
  before?(dt: number): void
  after?(dt: number): void
  frame?(alpha: number, dt: number): void
  blast?(at: Vec, radius: number, power: number): void
}

export class Physics {
  readonly R: Rapier
  readonly world: World
  readonly ground: Ground
  readonly events: Events
  readonly water: Water
  readonly walkers: Walkers
  readonly dynamics: Dynamics
  readonly impacts: Impacts
  readonly focus = vec()
  readonly scope: Scope
  roads: number[][][] = []
  time = 0
  step = STEP
  steps = 0
  #queue: EventQueue
  #bank = 0
  #coarse = false
  #sweeping = true
  #debt = 0
  #lag = 1 / 60
  #stale = false
  #terrain: Collider | null = null
  #surfaces = new Map<number, Surface>()
  #dynamicOf = new Map<number, number>()
  #carParts = new Set<number>()
  #parts: PhysicsPart[] = []
  #ray: { origin: Vec; dir: Vec; pointAt(t: number): Vec }
  #found: RayColliderIntersection
  #spare: RayColliderIntersection
  #hit: RayHit = { distance: 0, point: vec(), normal: vec(0, 1, 0), surface: 'asphalt', dynamic: -1, collider: -1 }
  #splash: GameEvents['splash']
  #way = vec()
  #room: Cuboid
  #aside = vec()

  static async create(options: PhysicsOptions): Promise<Physics> {
    return new Physics(await loadRapier(), options)
  }

  constructor(R: Rapier, { ground, events }: PhysicsOptions) {
    this.R = R
    this.#room = new R.Cuboid(1, 1, 1)
    this.ground = ground
    this.events = events
    this.world = new R.World({ x: 0, y: -9.81, z: 0 })
    this.water = new Water(ground)
    this.dynamics = new Dynamics(R, this.world, ground, this.focus)
    this.walkers = new Walkers(R, this.world, this.focus, this.dynamics)
    this.scope = new Scope(this.dynamics)
    const blank = () => ground.normal(0, 0).clone().set(0, 0, 0)
    this.#splash = { force: 0, position: blank() }
    this.impacts = new Impacts(
      this.world,
      events,
      {
        dynamicOf: (collider) => this.#dynamicOf.get(collider),
        isCar: (collider) => this.#carParts.has(collider),
        kindOf: (collider, x, z) => this.#impactOf(collider, x, z),
        massOf: (index) => this.dynamics.masses[index],
        nameOf: (index) => this.dynamics.kinds[index],
        dozing: (index) => this.dynamics.dozing(index),
        struck: (index, time) => this.dynamics.toss(index, time),
        leaned: (first, second) => this.dynamics.lean(first, second)
      },
      blank()
    )
    this.#queue = new R.EventQueue(true)
    this.#ray = new R.Ray(vec(), vec(0, -1, 0))
    this.#found = new R.RayColliderIntersection(null as never, 0, vec())
    this.#spare = new R.RayColliderIntersection(null as never, 0, vec())
    this.#setPace(false)
  }

  update(dt: number) {
    if (dt > 0) this.#lag += (Math.min(dt, 0.1) - this.#lag) * 0.08
    const heavy = this.dynamics.awake > (this.#coarse ? THIN : CROWD) || this.#lag > (this.#coarse ? BRISK : LAZY)
    if (heavy !== this.#coarse) this.#setPace(heavy)
    this.attend(dt)
    const step = this.step
    const sim = step * PACE
    const paid = this.#debt * Math.min(1, dt > 0 ? dt * REPAY : 0)
    this.#debt -= paid
    this.#bank = Math.min(this.#bank + (dt > 0 ? dt : 0) - paid, LONGEST)
    const steps = Math.max(0, Math.floor(this.#bank / step + 1e-6))
    this.#bank = Math.max(0, this.#bank - steps * step)
    this.steps = steps
    this.walkers.drive(steps * sim)
    const beside = steps > 0 && this.dynamics.rests(this.focus.x, this.focus.z, BESIDE)
    for (let i = 0; i < steps; i++) {
      this.water.time = this.time
      for (const part of this.#parts) part.before?.(sim)
      this.dynamics.scan()
      this.#sweep(beside || this.dynamics.stirring)
      if (i === steps - 1) this.dynamics.prepare(i > 0)
      this.dynamics.float(this.water, sim, this.splash)
      stepWorld(this.world, this.#queue)
      this.#stale = false
      this.time += step
      this.impacts.collect(this.#queue, this.time)
      this.dynamics.lull()
      for (const part of this.#parts) part.after?.(sim)
    }
    if (steps) {
      this.dynamics.finish()
      this.dynamics.patrol(this.water)
    }
    const alpha = Math.max(0, this.#bank / step)
    this.dynamics.interpolate(alpha)
    for (const part of this.#parts) part.frame?.(alpha, dt)
    this.impacts.flush()
  }

  attend(dt = 0) {
    if (this.scope.follow(this.focus, dt)) this.#stale = true
  }

  attach(part: PhysicsPart) {
    this.#parts.push(part)
    return () => {
      const at = this.#parts.indexOf(part)
      if (at >= 0) this.#parts.splice(at, 1)
    }
  }

  setTerrain({ heights, columns, rows, sizeX, sizeZ }: TerrainSpec) {
    if (heights.length !== columns * rows) throw new Error(`terrain needs ${columns * rows} heights, got ${heights.length}`)
    const { R, world } = this
    if (this.#terrain) world.removeCollider(this.#terrain, false)
    this.#stale = true
    const turned = new Float32Array(columns * rows)
    for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) turned[column * rows + row] = heights[row * columns + column]
    this.#terrain = world.createCollider(
      R.ColliderDesc.heightfield(rows - 1, columns - 1, turned, { x: sizeX, y: 1, z: sizeZ }, R.HeightFieldFlags.FIX_INTERNAL_EDGES)
        .setFriction(FLOOR)
        .setRestitution(BOUNCE)
        .setCollisionGroups(GROUPS.terrain)
    )
    this.#terrain.clearShapeCache()
  }

  addStatics(list: StaticSpec[]): number[] {
    const { R, world } = this
    const turn = quat()
    this.#stale = true
    return list.map((spec) => {
      const feel = SURFACES[spec.surface]
      const at = spec.at ?? ORIGIN
      const desc = describeShape(R, spec)
        .setTranslation(at[0], at[1], at[2])
        .setRotation(rotationOf(spec, turn))
        .setFriction(spec.friction ?? feel.friction)
        .setRestitution(spec.restitution ?? BOUNCE)
        .setCollisionGroups((spec.slender ?? isSlender(spec)) ? GROUPS.slender : GROUPS.static)
      if (spec.surface === 'ice') desc.setFrictionCombineRule(R.CoefficientCombineRule.Min)
      const collider = world.createCollider(desc)
      const [bx, by, bz, reach] = boundsOf(spec)
      const middle = turnBy(vec(bx, by, bz), turn, vec())
      collider.clearShapeCache()
      this.scope.add(collider, at[0] + middle.x, at[2] + middle.z, reach)
      this.#surfaces.set(collider.handle, spec.surface)
      return collider.handle
    })
  }

  removeStatics(handles: number[]) {
    this.#stale = true
    for (const handle of handles) {
      const collider = this.world.getCollider(handle)
      if (collider) this.world.removeCollider(collider, true)
      this.scope.remove(handle)
      this.#surfaces.delete(handle)
    }
  }

  veil(handles: readonly number[]) {
    this.#stale = true
    this.scope.veil(handles)
  }

  fills(handles: readonly number[], point: Vec) {
    return handles.some((handle) => this.world.getCollider(handle)?.containsPoint(point))
  }

  reveal(handles: readonly number[], wary = true) {
    this.#stale = true
    this.scope.reveal(handles, this.focus, wary)
  }

  addDynamics(list: DynamicSpec[]): number[] {
    this.#stale = true
    return this.dynamics.add(list, (collider, index) => this.#dynamicOf.set(collider, index))
  }

  sync(target: SyncTarget) {
    return this.dynamics.sync(target)
  }

  positionOf(id: string | number, out: Vec) {
    const index = this.dynamics.find(id)
    if (index < 0) return null
    const { pose } = this.dynamics
    out.x = pose[index * 7]
    out.y = pose[index * 7 + 1]
    out.z = pose[index * 7 + 2]
    return out
  }

  kick(id: string | number, x: number, y: number, z: number) {
    this.dynamics.kick(this.dynamics.find(id), { x: x / PACE, y: y / PACE, z: z / PACE })
  }

  blast(at: Vec, radius: number, power: number) {
    this.dynamics.blast(at, radius, power)
    for (const part of this.#parts) part.blast?.(at, radius, power)
  }

  reset(id: string | number) {
    this.dynamics.restore(this.dynamics.find(id))
  }

  resetAll() {
    for (let i = 0; i < this.dynamics.count; i++) this.dynamics.restore(i)
  }

  resetFar(limit: number, clear = 60) {
    let count = 0
    for (let i = 0; i < this.dynamics.count; i++) {
      if (this.dynamics.strayed(i) <= limit || !this.dynamics.clearOf(i, clear)) continue
      this.dynamics.restore(i)
      count++
    }
    return count
  }

  tidy(clear: number) {
    let count = 0
    for (let i = 0; i < this.dynamics.count; i++) {
      if (!this.dynamics.clearOf(i, clear) || !this.dynamics.moved(i)) continue
      this.dynamics.restore(i)
      count++
    }
    return count
  }

  addWalkers(count: number) {
    return this.walkers.add(count)
  }

  setWalker(i: number, x: number, y: number, z: number) {
    this.walkers.set(i, x, y, z)
  }

  setWaves(waves: Waves | null, flow: Flow | null = null) {
    if (waves) this.water.waves = waves
    this.water.flow = flow
  }

  raycast(origin: Vec, direction: Vec, max: number, filter: RayFilter = 'solid', ignore?: number): RayHit | null {
    const hit = this.cast(origin, direction, max, filter, ignore)
    if (hit) hit.surface = this.surfaceOf(hit.collider, hit.point.x, hit.point.z)
    return hit
  }

  cast(origin: Vec, direction: Vec, max: number, filter: RayFilter, ignore?: number): RayHit | null {
    if (this.#stale) this.#refresh()
    let found = this.#shoot(origin, direction, max, filter, ignore)
    if (!found && this.#slipped(origin, direction, max, filter)) {
      const aside = this.#aside
      aside.x = origin.x + NUDGE
      aside.y = origin.y
      aside.z = origin.z + NUDGE
      found = this.#shoot(aside, direction, max, filter, ignore)
    }
    if (!found) return null
    const hit = this.#hit
    const distance = found.timeOfImpact
    hit.distance = distance
    hit.point.x = origin.x + direction.x * distance
    hit.point.y = origin.y + direction.y * distance
    hit.point.z = origin.z + direction.z * distance
    hit.normal.x = found.normal.x
    hit.normal.y = found.normal.y
    hit.normal.z = found.normal.z
    hit.collider = found.collider.handle
    hit.dynamic = this.#dynamicOf.get(hit.collider) ?? -1
    return hit
  }

  occupied(at: Vec, turn: Quat, half: Vec) {
    const room = this.#room
    room.halfExtents.x = half.x
    room.halfExtents.y = half.y
    room.halfExtents.z = half.z
    return this.world.intersectionWithShape(at, turn, room, undefined, RAYS.fixed) !== null
  }

  clearance(from: Vec, to: Vec, filter: RayFilter = 'camera') {
    const way = this.#way
    way.x = to.x - from.x
    way.y = to.y - from.y
    way.z = to.z - from.z
    const length = Math.sqrt(way.x * way.x + way.y * way.y + way.z * way.z)
    if (length < 1e-4) return 1
    way.x /= length
    way.y /= length
    way.z /= length
    const hit = this.cast(from, way, length, filter)
    return hit ? hit.distance / length : 1
  }

  surfaceOf(collider: number | Collider, x = 0, z = 0): Surface {
    const handle = typeof collider === 'number' ? collider : collider.handle
    if (handle === this.#terrain?.handle) return this.ground.surface(x, z)
    const known = this.#surfaces.get(handle)
    if (known) return known
    const index = this.#dynamicOf.get(handle)
    if (index === undefined) return 'metal'
    const kind = this.dynamics.kinds[index]
    return kind === 'metal' || kind === 'snow' || kind === 'stone' || kind === 'sand' ? kind : 'wood'
  }

  claim(colliders: Iterable<number>) {
    for (const collider of colliders) this.#carParts.add(collider)
  }

  release(colliders: Iterable<number>) {
    for (const collider of colliders) this.#carParts.delete(collider)
  }

  splash = (force: number, at: Vec) => {
    this.#splash.force = unit(force)
    this.#splash.position.set(at.x, at.y, at.z)
    this.events.emit('splash', this.#splash)
  }

  dispose() {
    this.#parts.length = 0
    this.#queue.free()
    this.world.free()
  }

  #sweep(on: boolean) {
    if (on === this.#sweeping) return
    this.#sweeping = on
    this.world.integrationParameters.maxCcdSubsteps = on ? 1 : 0
  }

  #refresh() {
    this.#stale = false
    this.world.timestep = GLANCE
    stepWorld(this.world, this.#queue)
    this.world.timestep = this.step * PACE
    this.#queue.clear()
    this.dynamics.lull()
  }

  #shoot(origin: Vec, direction: Vec, max: number, filter: RayFilter, ignore?: number) {
    const { world } = this
    const ray = this.#ray
    ray.origin = origin
    ray.dir = direction
    const solid = filter !== 'wheel'
    const found = world.broadPhase.castRayAndGetNormal(world.narrowPhase, world.bodies, world.colliders, ray, max, solid, undefined, RAYS[filter], undefined, ignore, undefined, this.#found)
    if (!(RAYS[filter] & FIXED) || !this.scope.leaves(origin, direction, max)) return found
    return this.scope.cast(ray, max, solid, RAYS[filter] & 0xffff, found, this.#spare)
  }

  #slipped(origin: Vec, direction: Vec, max: number, filter: RayFilter) {
    if (!this.#terrain || !(RAYS[filter] & TERRAIN)) return false
    const { ground } = this
    if (origin.y + direction.y * max > ground.height(origin.x + direction.x * max, origin.z + direction.z * max)) return false
    return origin.y > ground.height(origin.x, origin.z)
  }

  #setPace(coarse: boolean) {
    const step = coarse ? STEP * 2 : STEP
    this.#coarse = coarse
    this.#bank += step - this.step
    this.#debt += step - this.step
    this.step = step
    this.world.timestep = this.step * PACE
    this.world.numSolverIterations = coarse ? 4 : 3
  }

  #impactOf(collider: number, x: number, z: number): ImpactKind {
    return SURFACES[this.surfaceOf(collider, x, z)].impact
  }
}
