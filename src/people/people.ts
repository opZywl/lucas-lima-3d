import { Group, Matrix4, type PerspectiveCamera } from 'three/webgpu'
import type { Ctx } from '../core/context.ts'
import type { BiomeId, Frame } from '../types.ts'
import { Brain, dice, Route, type Actor } from './brain.ts'
import { CAST, pack, type Role } from './cast.ts'
import { Crowd } from './crowd.ts'
import { FLOATS, STATE, WEAR } from './look.ts'
import { Motion, type Clip } from './motion.ts'
import type { PeoplePlan, PersonBody, PoseId } from './types.ts'

const NEAR = 18
const MIDDLE = 55
const HIDDEN = 230
const LONG = STATE * 4
const PREVIOUS = (STATE + 1) * 4
const HANDS = new Set<PoseId>(['phone', 'call', 'photo', 'lie'])
const FLOOR = new Set<PoseId>(['sitGround', 'lie'])
const PROPS: Record<string, number> = { phone: 1 << WEAR.phone, call: 1 << WEAR.call, photo: 1 << WEAR.photo }

interface Person {
  actor: Actor
  role: Role
  crowd: Crowd
  level: number
  seen: number
  wear: number
  state: Float32Array
}

const smooth = (x: number) => x * x * (3 - 2 * x)

export class People {
  #ctx: Ctx
  #motion: Motion
  #brain: Brain
  #root = new Group()
  #crowds: Crowd[] = []
  #people: Person[] = []
  #view = new Matrix4()
  #planes = new Float32Array(16)
  #tick = 0
  #off: () => void

  static async create(ctx: Ctx, plan: PeoplePlan, enter: (group: Group) => Promise<void> | void = (group) => void ctx.scene.add(group)): Promise<People> {
    const people = new People(ctx, await Motion.create(ctx.assets), plan)
    await people.#populate(plan)
    await enter(people.#root)
    return people
  }

  constructor(ctx: Ctx, motion: Motion, plan: PeoplePlan) {
    this.#ctx = ctx
    this.#motion = motion
    this.#brain = new Brain(ctx.ground, ctx.car, 7, plan.blocks)
    this.#root.name = 'people'
    this.#off = ctx.events.on('horn', () => this.#brain.honk())
  }

  async #populate(plan: PeoplePlan) {
    const { quality } = this.#ctx
    const random = dice(11)
    const wanted = plan.walks.reduce((sum, walk) => sum + walk.count, 0) + plan.spots.length
    const share = Math.min(1, quality.density, quality.people / Math.max(1, wanted))
    const decks = new Map<string, Role[]>()
    const used = new Map<string, number>()
    const picks: { actor: Actor; role: Role; look: number; biome: BiomeId }[] = []

    const draw = (biome: BiomeId, child: boolean, floor: boolean) => {
      const key = `${biome}${child}${floor}`
      let deck = decks.get(key)
      if (!deck?.length) {
        deck = CAST.filter((role) => role.looks[biome] && !!role.child === child && !(floor && role.skirt))
        for (let i = deck.length - 1; i > 0; i--) {
          const j = Math.floor(random() * (i + 1))
          ;[deck[i], deck[j]] = [deck[j], deck[i]]
        }
        decks.set(key, deck)
      }
      return deck.pop()!
    }

    const cast = (biome: BiomeId, child: boolean, floor = false) => {
      const role = draw(biome, child, floor)
      const count = used.get(role.id + biome) ?? 0
      used.set(role.id + biome, count + 1)
      const actor = this.#brain.add({ rig: this.#motion.rig(role.rig), scale: 0.94 + random() * 0.11, child, x: 0, z: 0, yaw: 0 })
      picks.push({ actor, role, look: count, biome })
      return actor
    }

    let owed = 0
    let given = 0
    for (const walk of plan.walks) {
      if (walk.path.length < 2) continue
      const route = new Route(walk.path, walk.loop)
      if (route.total < 2) continue
      owed += walk.count * share
      const count = Math.round(owed) - given
      given += count
      for (let i = 0; i < count; i++) {
        const luck = random()
        const pace = walk.pace ?? (luck < 0.2 ? 'stroll' : luck < 0.88 ? 'walk' : 'brisk')
        const lead = cast(walk.biome, false)
        this.#brain.walk(lead, route, ((i + random() * 0.6) / count) * route.total, random() < 0.5 ? 1 : -1, pace)
        if (i + 1 < count && pace !== 'run' && random() < 0.34) {
          i++
          this.#brain.follow(cast(walk.biome, random() < 0.45), lead, random() < 0.5 ? 1 : -1)
        }
      }
    }
    const spots = plan.spots.length
    const keep = Math.round(spots * share)
    for (let i = 0, taken = 0; i < spots; i++) {
      if (Math.floor(((i + 1) * keep) / spots) <= taken) continue
      taken++
      const { at, yaw, pose, biome, seat, radius = 3.5 } = plan.spots[i]
      const actor = cast(biome, !HANDS.has(pose) && random() < 0.16, FLOOR.has(pose))
      if (pose === 'skate') {
        const ring = Array.from({ length: 24 }, (_, k): [number, number] => [at[0] + Math.sin(yaw + (k / 24) * Math.PI * 2) * radius, at[2] + Math.cos(yaw + (k / 24) * Math.PI * 2) * radius])
        const route = new Route(ring, true)
        this.#brain.walk(actor, route, 0, random() < 0.5 ? 1 : -1, 'skate')
      } else this.#brain.stay(actor, pose, at, yaw, seat)
    }

    const roles = [...new Set(picks.map((pick) => pick.role))]
    this.#crowds = await Promise.all(roles.map((role) => Crowd.create(this.#ctx.assets, role.id, this.#motion.rig(role.rig), this.#motion.bones, picks.filter((pick) => pick.role === role).length, this.#root, [true, true, false])))
    for (const { actor, role, look, biome } of picks) {
      const looks = role.looks[biome]!
      const outfit = looks[look % looks.length]
      const jitter = 0.93 + random() * 0.14
      const vary = (tint?: [number, number, number]) => pack((tint ?? [1, 1, 1]).map((v) => v * jitter) as [number, number, number])
      const state = new Float32Array(FLOATS)
      state[LONG] = vary(outfit.top)
      state[LONG + 1] = vary(outfit.bottom)
      state[LONG + 2] = pack(outfit.accent)
      const wear = (outfit.wear ?? []).reduce((sum, kind) => sum | (1 << WEAR[kind]), 0)
      this.#people.push({ actor, role, crowd: this.#crowds[roles.indexOf(role)], level: 3, seen: -9, wear, state })
    }
    for (const crowd of this.#crowds) crowd.warm()
  }

  #frustum(camera: PerspectiveCamera) {
    const m = this.#view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements
    const planes = this.#planes
    for (let i = 0; i < 4; i++) {
      const row = i >> 1
      const sign = i & 1 ? -1 : 1
      const x = m[3] + sign * m[row]
      const y = m[7] + sign * m[4 + row]
      const z = m[11] + sign * m[8 + row]
      const w = m[15] + sign * m[12 + row]
      const size = Math.hypot(x, y, z) || 1
      planes[i * 4] = x / size
      planes[i * 4 + 1] = y / size
      planes[i * 4 + 2] = z / size
      planes[i * 4 + 3] = w / size
    }
  }

  #inside(x: number, y: number, z: number, margin: number) {
    const p = this.#planes
    for (let i = 0; i < 16; i += 4) if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] < -margin) return false
    return true
  }

  #pose(state: Float32Array, at: number, clip: Clip, time: number) {
    const f = time * clip.fps
    const first = Math.min(Math.floor(f), clip.frames - 1)
    const second = clip.loop ? (first + 1) % clip.frames : Math.min(first + 1, clip.frames - 1)
    state[at] = clip.row + first
    state[at + 1] = clip.row + second
    state[at + 2] = Math.min(1, f - first)
  }

  #write(person: Person) {
    const { actor: p, state, wear } = person
    if (person.seen === this.#tick - 1) state.copyWithin(PREVIOUS, 0, LONG)
    const drop = this.#brain.offset(p, p.a)
    const w = p.b ? smooth(p.w) : 0
    state[0] = p.x
    state[1] = p.y + p.lift + (p.b && !p.upper ? drop + (this.#brain.offset(p, p.b) - drop) * w : drop)
    state[2] = p.z
    state[3] = p.yaw
    this.#pose(state, 4, p.a, p.ta)
    state[7] = w
    if (p.b) {
      this.#pose(state, 8, p.b, p.tb)
      state[11] = p.upper ? 1 : 0
    }
    state[12] = p.gaze
    state[13] = p.nod
    state[14] = p.scale
    state[LONG + 3] = wear | (PROPS[p.b && p.w > 0.45 ? p.b.name : p.a.name] ?? 0)
    if (person.seen !== this.#tick - 1) state.copyWithin(PREVIOUS, 0, LONG)
    person.seen = this.#tick
  }

  update(frame: Frame): void {
    const { camera, quality } = this.#ctx
    const eye = camera.position
    this.#tick++
    this.#brain.update(frame.dt, eye.x, eye.z)
    this.#frustum(camera)
    const zoom = (Math.tan((camera.fov * Math.PI) / 360) / 0.4142) * (quality.mobile || quality.tier === 'low' ? 1.7 : 1)
    for (const crowd of this.#crowds) crowd.begin()
    for (const person of this.#people) {
      const p = person.actor
      if (!p.awake) continue
      const dx = p.x - eye.x
      const dy = p.y + 1 - eye.y
      const dz = p.z - eye.z
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz)
      if (distance > HIDDEN) continue
      const far = distance * zoom
      const slack = person.level === 0 ? 1.07 : 0.95
      const reach = person.level <= 1 ? 1.05 : 0.97
      person.level = far < NEAR * slack ? 0 : far < MIDDLE * reach ? 1 : 2
      if (!this.#inside(p.x, p.y + 0.9, p.z, person.level < 2 ? 8 : 2)) continue
      this.#write(person)
      person.crowd.push(person.level, person.state)
    }
    for (const crowd of this.#crowds) crowd.end()
  }

  bodies(): readonly PersonBody[] {
    return this.#brain.bodies
  }

  dispose(): void {
    this.#off()
    for (const crowd of this.#crowds) crowd.dispose()
    this.#motion.dispose()
    this.#root.removeFromParent()
  }
}
