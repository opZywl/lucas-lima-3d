import { Group, Matrix4, Vector3, type PerspectiveCamera } from 'three/webgpu'
import type { BiomeData } from '../biomes/data.ts'
import type { Ctx } from '../core/context.ts'
import { rest } from '../core/rest.ts'
import type { Frame } from '../types.ts'
import { SPECIES, type Species } from '../vegetation/species.ts'
import type { Hand } from './acting/kit.ts'
import { FACE_AT } from './draw/board.ts'
import { Crowd } from './draw/crowd.ts'
import { readFolk, type FolkMeta } from './draw/folk.ts'
import { enrich } from './extras.ts'
import { Homes, type Home } from './mind/homes.ts'
import { Mind } from './mind/mind.ts'
import { Person } from './mind/person.ts'
import { Stream, type View } from './mind/stream.ts'
import { survey } from './surroundings.ts'
import type { PeoplePlan, PersonBody } from './types.ts'

const NEAR = 14
const MIDDLE = 38
const HIDDEN = 240
const SHADED = 52
const KIT = 26
const HANDS: Hand[] = ['open', 'fist', 'point']

const girth = (name: string) => {
  const kind = SPECIES[name as Species]
  return kind?.kind === 'tree' ? kind.trunkRadius : 0
}

const pop = (v: number) => {
  if (v >= 1) return 1
  if (v <= 0) return 0
  const t = v - 1
  return 1 + 2.9 * t * t * t + 1.9 * t * t
}

export class People implements View {
  readonly mind: Mind
  readonly crowd: Crowd
  milliseconds = 0
  drawn = 0
  #ctx: Ctx
  #stream: Stream
  #root: Group
  #parts: Map<string, number>
  #hands = new Map<Hand, [number, number]>()
  #emotes = new Map<string, number>()
  #kits: Uint8Array[]
  #counts: Uint8Array
  #bodies: PersonBody[]
  #view = new Matrix4()
  #planes = new Float32Array(16)
  #tick = 0
  #off: (() => void)[] = []

  static async create(ctx: Ctx, plan: PeoplePlan, enter: (group: Group) => Promise<void> | void = (group) => void ctx.scene.add(group)): Promise<People> {
    const { assets, quality } = ctx
    const [meta, bytes, ids] = await Promise.all([assets.json<FolkMeta>('people/folk.json'), assets.binary('people/folk.bin'), assets.json<string[]>('biomes/index.json').catch(() => [] as string[])])
    const packs = (await Promise.all(ids.map((id) => assets.json<BiomeData>(`biomes/${id}.json`).catch(() => null)))).filter((pack) => pack !== null)
    const { solids, fires } = await survey(ctx.ground, packs, girth, rest)
    const homes = new Homes(11, rest)
    await homes.settle(enrich({ ...plan, fires }, solids))
    const root = new Group()
    root.name = 'people'
    const { list } = homes
    const count = Math.min(quality.people, list.length)
    const folk = readFolk(meta, bytes)
    const crowd = await Crowd.create(folk, Math.max(1, count), root, true, rest)
    const persons: Person[] = []
    for (let i = 0; i < count; i++) {
      persons.push(new Person(i, list[i].look, list[i].seed))
      await rest()
    }
    const people = new People(ctx, root, crowd, folk.partOf, new Mind(ctx.ground, solids, ctx.car, persons, homes.scenes), list)
    crowd.warm()
    await enter(root)
    return people
  }

  private constructor(ctx: Ctx, root: Group, crowd: Crowd, parts: Map<string, number>, mind: Mind, homes: Home[]) {
    this.#ctx = ctx
    this.#root = root
    this.#parts = parts
    this.crowd = crowd
    this.mind = mind
    this.#bodies = mind.people.map((person) => person.body)
    this.#kits = mind.people.map(() => new Uint8Array(KIT))
    this.#counts = new Uint8Array(mind.people.length)
    for (const hand of HANDS) this.#hands.set(hand, [parts.get(`hand:${hand}R`)!, parts.get(`hand:${hand}L`)!])
    for (const [name, id] of parts) if (name.startsWith('emote:')) this.#emotes.set(name.slice(6), id)
    this.#stream = new Stream(homes, mind, (person, home) => this.#dress(person, home))
    this.#listen()
  }

  #listen() {
    const { events } = this.#ctx
    const { news } = this.mind
    const impact = { kind: 'soft' as const, force: 0, position: new Vector3() }
    const splash = { force: 0.35, position: new Vector3() }
    this.mind.thud = ({ actor }, force) => {
      impact.force = force
      impact.position.set(actor.x, actor.y + 0.5, actor.z)
      events.emit('impact', impact)
    }
    this.mind.splash = ({ actor }) => {
      splash.position.set(actor.x, this.#ctx.ground.water(actor.x, actor.z), actor.z)
      events.emit('splash', splash)
    }
    this.#off.push(
      events.on('horn', () => news.horn()),
      events.on('boom', ({ position, radius }) => news.boom(position, radius)),
      events.on('crash', ({ position, force }) => news.crash(position, force)),
      events.on('wreck', ({ position }) => news.wreck(position)),
      events.on('repaired', () => news.party(26, 0.8)),
      events.on('goal', () => news.party(45)),
      events.on('strike', () => news.party(60)),
      events.on('unlock', () => news.party(38, 0.7)),
      events.on('flip', () => news.party(45, 0.75)),
      events.on('jump', ({ meters }) => meters > 9 && news.party(45, 0.6)),
      events.on('lap', () => news.party(60)),
      events.on('hop', () => news.party(16, 0.35)),
      events.on('lowrider', ({ up }) => up && news.party(20, 0.6)),
      events.on('happening', ({ state }) => news.happening(state))
    )
  }

  #dress(person: Person, home: Home) {
    const { look, seed } = home
    const kit = this.#kits[person.id]
    let count = 0
    for (const name of look.parts) {
      const part = this.#parts.get(name)
      if (part !== undefined && count < KIT - 4) kit[count++] = part
    }
    this.#counts[person.id] = count
    person.actor.dress(look, seed)
    this.crowd.board.dress(person.id, look.tones, look.pattern, look.hat)
    person.seen = -9
    person.level = 1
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
      const size = Math.sqrt(x * x + y * y + z * z) || 1
      planes[i * 4] = x / size
      planes[i * 4 + 1] = y / size
      planes[i * 4 + 2] = z / size
      planes[i * 4 + 3] = w / size
    }
  }

  sees(x: number, y: number, z: number, margin: number) {
    const p = this.#planes
    for (let i = 0; i < 16; i += 4) if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] < -margin) return false
    return true
  }

  #draw(person: Person, dt: number, zoom: number) {
    const { actor: p, id } = person
    const { position: eye } = this.#ctx.camera
    const dx = p.x - eye.x
    const dy = p.y + 1 - eye.y
    const dz = p.z - eye.z
    const distance = Math.sqrt(dx * dx + dy * dy + dz * dz)
    p.scale = pop(person.born)
    if (distance > HIDDEN || p.scale < 0.03 || !this.sees(p.x, p.y + 0.9, p.z, distance < SHADED ? 5 : 1.6)) {
      p.skip(dt)
      person.lag = 0
      return
    }
    const far = distance * zoom
    const { crowd } = this
    const { board } = crowd
    const fresh = person.seen !== this.#tick - 1
    person.seen = this.#tick
    person.lag += dt
    const { level } = person
    person.level = far < NEAR * (level === 0 ? 1.08 : 0.96) ? 0 : far < MIDDLE * (level <= 1 ? 1.05 : 0.97) ? 1 : 2
    const still = far > 30 && person.mode === 'spot' && !p.over ? 1 : 0
    const every = (far < 22 ? 1 : far < 60 ? 2 : far < 110 ? 3 : 5) + still
    if (fresh) p.settle()
    if (fresh || (this.#tick + id) % every === 0) {
      const start = board.start(id)
      p.update(person.lag, this.mind.floor)
      person.lag = 0
      p.write(board.data, start)
      board.data.set(p.expression(), start + FACE_AT * 4)
      board.place(id, p.x, p.y + p.look.heel, p.z, distance < SHADED)
    }
    const kit = this.#kits[id]
    let count = this.#counts[id]
    kit[count++] = this.#hands.get(p.hands[0])![0]
    kit[count++] = this.#hands.get(p.hands[1])![1]
    if (p.item && p.puppet.gripSize > 0.02) {
      const item = this.#parts.get(p.item)
      if (item !== undefined) kit[count++] = item
    }
    if (p.emote && p.puppet.halo > 0.02) {
      const emote = this.#emotes.get(p.emote)
      if (emote !== undefined) kit[count++] = emote
    }
    crowd.push(id, person.level, kit, count)
    this.drawn++
  }

  update(frame: Frame): void {
    const began = performance.now()
    const { camera, quality, car } = this.#ctx
    const dt = Math.min(frame.dt, 0.1)
    this.#tick++
    this.drawn = 0
    this.#frustum(camera)
    this.#stream.update(dt, car.position.x, car.position.z, this)
    this.mind.update(dt)
    const zoom = (Math.tan((camera.fov * Math.PI) / 360) / 0.4142) * (quality.mobile || quality.tier === 'low' ? 1.7 : 1)
    const { people } = this.mind
    this.crowd.begin()
    for (let i = 0; i < people.length; i++) if (people[i].mode !== 'off') this.#draw(people[i], dt, zoom)
    this.crowd.end()
    this.milliseconds += (performance.now() - began - this.milliseconds) * 0.04
  }

  bodies(): readonly PersonBody[] {
    return this.#bodies
  }

  dispose(): void {
    for (const off of this.#off) off()
    this.crowd.dispose()
    this.#root.removeFromParent()
  }
}
