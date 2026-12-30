import blast from '@shared/blast.json'
import { Group, Vector3, type PerspectiveCamera } from 'three/webgpu'
import type { BiomeData } from '../biomes/data.ts'
import { CENTRE } from '../blast/name.ts'
import type { Ctx } from '../core/context.ts'
import { rest } from '../core/rest.ts'
import { Sight } from '../core/sight.ts'
import type { Frame } from '../types.ts'
import { SPECIES } from '../vegetation/species.ts'
import { calmness, waveHeight } from '../water/waves.ts'
import type { Hand } from './acting/kit.ts'
import { FACE_AT } from './draw/board.ts'
import { Crowd } from './draw/crowd.ts'
import { readFolk, type FolkMeta } from './draw/folk.ts'
import { Homes, type Home } from './mind/homes.ts'
import { Mind } from './mind/mind.ts'
import { Person } from './mind/person.ts'
import { Stream, type View } from './mind/stream.ts'
import type { Things } from './mind/things.ts'
import { furnish } from './places/index.ts'
import { girthOf, survey } from './surroundings.ts'
import type { Flat, PeoplePlan, PersonBody } from './types.ts'
import { REAL } from './real.ts'

const NEAR = 14
const MIDDLE = 38
const HIDDEN = 240
const SHADED = 52
const KIT = 26
const DISTANT = 45
const INSIDE = -3
const DISSOLVE = 1.2
const BEAT = 1 / 60
const CAST = 4
const SPARE = 2
const TIGHT = 1.4
const LEAST = 20
const MOST = 150
const EXTRA = 6
const URGENT = 26
const VANISH = 0.45
const PATIENT = 4
const FEW = 30
const ASIDE = 34
const COVERED = 22
const SPOTTED = 11
const DOZE = 6
const RIM = 0.7
const CLOSE_BY = 6
const FAR_OFF = 40
const BRISK = 60
const SKY = 11
const WATCH = 3
const POSED = 12
const HANDS: Hand[] = ['open', 'fist', 'point']
const BOMBS = (blast.seats as (string | number)[][]).map((seat) => [seat[1], seat[3]] as Flat)

const pop = (v: number) => {
  if (v >= 1) return 1
  if (v <= 0) return 0
  const t = v - 1
  return 1 + 2.9 * t * t * t + 1.9 * t * t
}

export class People implements View {
  readonly mind: Mind
  readonly crowd: Crowd
  milliseconds = REAL
  drawn = 0
  posed = 0
  x = REAL
  y = REAL
  z = REAL
  toX = REAL
  toZ = -1
  #ctx: Ctx
  #stream: Stream
  #root: Group
  #parts: Map<string, number>
  #hands = new Map<Hand, [number, number]>()
  #emotes = new Map<string, number>()
  #kits: Uint8Array[]
  #counts: Uint8Array
  #full: Uint8Array
  #rows: number[]
  #bodies: PersonBody[]
  #sight = new Sight()
  #stale = true
  #edge = Infinity
  #reserve: number
  #skirt: number
  #turn = 0
  #peek = 0
  #pace = 1 / 60
  #now = REAL
  #curtain = false
  #wave = REAL
  #off: (() => void)[] = []

  static async create(ctx: Ctx, plan: PeoplePlan, enter: (group: Group) => Promise<void> | void = (group) => void ctx.scene.add(group), things?: Things, early = false): Promise<People> {
    const { assets, quality } = ctx
    const [meta, bytes, ids] = await Promise.all([assets.json<FolkMeta>('people/folk.json'), assets.binary('people/folk.bin'), assets.json<string[]>('biomes/index.json').catch(() => [] as string[])])
    const packs = (await Promise.all(ids.map((id) => assets.json<BiomeData>(`biomes/${id}.json`).catch(() => null)))).filter((pack) => pack !== null)
    const { solids, fires, heaps } = await survey(ctx.ground, packs, girthOf(SPECIES), rest, BOMBS)
    const homes = new Homes(11, rest)
    await homes.settle(await furnish({ ...plan, fires }, packs, solids, { chairs: !!things, bombs: BOMBS }, rest))
    const root = new Group()
    root.name = 'people'
    const { list } = homes
    const crew = Math.max(quality.people, LEAST)
    const few = crew < FEW
    const count = Math.min(Math.round(crew * (few ? TIGHT : SPARE)), MOST, list.length)
    const folk = readFolk(meta, bytes)
    const crowd = await Crowd.create(folk, Math.max(1, Math.min(count, crew + (few ? EXTRA >> 1 : EXTRA))), root, true, rest)
    const persons: Person[] = []
    for (let i = 0; i < count; i++) {
      persons.push(new Person(i, list[i].look, list[i].seed))
      await rest()
    }
    const mind = new Mind(ctx.ground, solids, ctx.car, persons, homes.scenes, 7, list)
    if (things) mind.seat(list, things, heaps)
    const people = new People(ctx, root, crowd, folk.partOf, mind, list)
    await rest()
    crowd.warm()
    await enter(root)
    await people.#assemble(early)
    people.#curtain = early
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
    this.#full = new Uint8Array(mind.people.length)
    this.#rows = Array.from({ length: crowd.capacity }, (_, i) => i)
    const few = ctx.quality.people < FEW
    this.#reserve = crowd.capacity < mind.people.length ? (few ? EXTRA >> 1 : EXTRA) : 0
    this.#skirt = few ? 2.4 : 5
    for (const person of mind.people) person.shown = false
    for (const hand of HANDS) this.#hands.set(hand, [parts.get(`hand:${hand}R`)!, parts.get(`hand:${hand}L`)!])
    for (const [name, id] of parts) if (name.startsWith('emote:')) this.#emotes.set(name.slice(6), id)
    this.#stream = new Stream(homes, mind, (person, home) => this.#dress(person, home))
    this.#listen()
  }

  async #assemble(early: boolean) {
    const { position, forward } = this.#ctx.car
    this.x = position.x
    this.y = position.y + 3
    this.z = position.z
    this.toX = forward.x
    this.toZ = forward.z
    await this.#stream.ready(this, early, rest)
    await this.#rehearse()
  }

  async #rehearse() {
    const { mind, crowd } = this
    const { board } = crowd
    await rest()
    mind.update(BEAT)
    for (let i = 0; i < CAST; i++) {
      const person = mind.people[i]
      if (!person || person.mode === 'off') continue
      await rest()
      person.actor.update(BEAT, mind.floor)
      person.actor.write(board.data, board.start(0))
      this.#pack(person)
      crowd.begin()
      crowd.push(0, 1, this.#kits[i], this.#full[i])
    }
    crowd.begin()
    crowd.end()
  }

  #listen() {
    const { events } = this.#ctx
    const { news, shows } = this.mind
    const impact = { kind: 'soft' as const, force: 0, position: new Vector3() }
    const splash = { force: 0.35, position: new Vector3() }
    this.mind.thud = ({ actor, apart }, force) => {
      const near = 1 - (apart - CLOSE_BY) / FAR_OFF
      if (near <= 0) return
      impact.force = force * Math.min(1, near)
      impact.position.set(actor.x, actor.y + 0.5, actor.z)
      events.emit('impact', impact)
    }
    this.mind.tide = (x, z, deep) => waveHeight(x, z, this.#now, calmness(deep))
    this.mind.splash = ({ actor }, force = 0.35) => {
      splash.force = force
      splash.position.set(actor.x, this.#ctx.ground.water(actor.x, actor.z), actor.z)
      events.emit('splash', splash)
    }
    this.#off.push(
      events.on('horn', () => news.horn()),
      events.on('boom', ({ position, radius }) => news.boom(position, radius)),
      events.on('dragon', ({ act, position }) => act === 'roar' && news.roar(position)),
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
      events.on('topple', ({ down, total }) => (down === total ? news.party(60) : news.topple())),
      events.on('happening', (show) => shows.hear(show.id, show.state, (show as { position?: Vector3 | null }).position ?? null))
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
    person.level = 1
    this.#leave(person)
  }

  #aim(camera: PerspectiveCamera) {
    const eye = camera.matrixWorld.elements
    const flat = Math.sqrt(eye[8] * eye[8] + eye[10] * eye[10]) || 1
    this.x = eye[12]
    this.y = eye[13]
    this.z = eye[14]
    this.toX = -eye[8] / flat
    this.toZ = -eye[10] / flat
    this.#sight.aim(camera)
  }

  sees(x: number, y: number, z: number, margin: number) {
    return this.#sight.sees(x, y, z, margin)
  }

  #leave(person: Person) {
    person.shown = person.fading = false
    if (person.row < 0) return
    this.#rows.push(person.row)
    person.row = -1
    this.#stale = true
  }

  #rest(person: Person, dt: number) {
    person.idle += dt
    if ((this.mind.tick + person.id) % 8) return
    person.actor.skip(person.idle)
    person.idle = 0
  }

  #least(fading: boolean) {
    let last: Person | null = null
    for (const person of this.mind.people) if (person.shown && person.fading === fading && (!last || person.worth > last.worth)) last = person
    return last
  }

  #admit(worth: number) {
    const { length } = this.#rows
    if (length > this.#reserve) return true
    const reach = worth * 1.12 + 3
    if (reach > this.#edge) return false
    const last = this.#least(false)
    this.#edge = last ? last.worth : 0
    if (!last || last.worth < reach) return false
    if (last.unseen) {
      this.#leave(last)
      return true
    }
    if (length) return (last.fading = true)
    if (worth > URGENT) return false
    this.#leave(this.#least(true) ?? last)
    return true
  }

  #enter(person: Person) {
    if (!this.#admit(person.worth)) return false
    const row = this.#rows.pop()
    if (row === undefined) return false
    const { actor } = person
    const { look } = actor
    person.row = row
    person.shown = true
    this.crowd.board.dress(row, look.tones, look.pattern, look.hat)
    actor.skip(person.idle)
    actor.settle()
    person.idle = person.lag = 0
    this.#stale = true
    return true
  }

  #pack(person: Person) {
    const { actor: p, id } = person
    let count = this.#counts[id]
    this.#wear(id, count++, this.#hands.get(p.hands[0])![0])
    this.#wear(id, count++, this.#hands.get(p.hands[1])![1])
    if (p.item && p.puppet.gripSize > 0.02) {
      const item = this.#parts.get(p.item)
      if (item !== undefined) this.#wear(id, count++, item)
    }
    if (p.emote && p.puppet.halo > 0.02) {
      const emote = this.#emotes.get(p.emote)
      if (emote !== undefined) this.#wear(id, count++, emote)
    }
    if (this.#full[id] === count) return
    this.#full[id] = count
    this.#stale = true
  }

  #wear(id: number, slot: number, part: number) {
    const kit = this.#kits[id]
    if (kit[slot] === part) return
    kit[slot] = part
    this.#stale = true
  }

  #draw(person: Person, dt: number, zoom: number) {
    const { actor: p, id } = person
    const turn = this.mind.tick + id
    const dx = p.x - this.x
    const dy = p.y + 1 - this.y
    const dz = p.z - this.z
    const distance = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (!person.shown && distance > NEAR && turn & 1) return this.#rest(person, dt)
    p.scale = pop(person.born)
    person.range = distance
    if (distance > HIDDEN || p.scale < 0.03 || !this.sees(p.x, p.y + 0.9, p.z, distance < SHADED ? this.#skirt : 1.6)) {
      this.#leave(person)
      person.waited = 0
      return this.#rest(person, dt)
    }
    const fresh = !person.shown
    const aside = !this.sees(p.x, p.y + 0.9, p.z, RIM)
    person.unseen = aside || person.hid
    person.worth = distance + (aside ? ASIDE : 0) + (person.hid ? COVERED : 0)
    if (person.fading && (person.veil -= dt / VANISH) <= 0) this.#leave(person)
    if (!person.shown && (!fresh || !this.#enter(person))) {
      person.waited++
      return this.#rest(person, dt)
    }
    if (fresh) person.veil = (person.waited > PATIENT || person.born < 1 || distance > DISTANT) && this.sees(p.x, p.y + 0.9, p.z, INSIDE) ? 0 : 1
    else if (person.veil < 1 && !person.fading) person.veil = Math.min(1, person.veil + dt / DISSOLVE)
    const far = distance * zoom
    const { board } = this.crowd
    const { level, row } = person
    person.lag += dt
    person.level = far < NEAR * (level === 0 ? 1.08 : 0.96) ? 0 : far < MIDDLE * (level <= 1 ? 1.05 : 0.97) ? 1 : 2
    if (person.level !== level) this.#stale = true
    if (fresh || turn % person.cadence === 0) {
      person.cadence = this.#cadence(person, far)
      const start = board.start(row)
      p.update(person.lag, this.mind.floor, person.level > 1)
      person.lag = 0
      this.posed++
      p.write(board.data, start)
      board.data.set(p.expression(), start + FACE_AT * 4)
      board.place(person, distance < SHADED)
      this.#pack(person)
    }
    this.drawn++
  }

  #cadence({ actor, mode, hid }: Person, far: number) {
    const { x, z } = this.#ctx.car.position
    const calm = mode === 'spot' && !actor.over
    if (hid && calm) return DOZE
    if (far < BRISK && (mode === 'fly' || mode === 'leap' || mode === 'ride')) return 1
    if (far < (calm ? NEAR * 0.6 : NEAR) || Math.abs(actor.x - x) + Math.abs(actor.z - z) < NEAR * 0.5) return 1
    const wait = far < 26 ? 1 / 37 : far < 45 ? 1 / 25 : 1 / 18
    return Math.max(1, Math.floor((calm ? wait * 1.5 : wait) / this.#pace + 0.2))
  }

  #scan(turn: number, most: number, again: boolean) {
    const { people } = this.mind
    for (let n = 0; n < most; n++) {
      turn = (turn + 1) % people.length
      const person = people[turn]
      if (again && !person.hid) continue
      const { actor, home, mode, range } = person
      if (mode === 'off' || !home || range > HIDDEN * 0.5 || !this.sees(actor.x, actor.y + 0.9, actor.z, RIM)) {
        person.hid = false
        continue
      }
      person.hid = this.#stream.covers(person, home, this)
      return turn
    }
    return turn
  }

  update(frame: Frame): void {
    const began = performance.now()
    const { camera, quality } = this.#ctx
    const { people } = this.mind
    const dt = Math.min(frame.dt, 0.1)
    this.#now = frame.time
    this.#pace += (Math.max(dt, 0.004) - this.#pace) * 0.05
    this.drawn = this.posed = 0
    this.#edge = Infinity
    this.#aim(camera)
    this.#stream.update(dt, this)
    if (this.#curtain) {
      this.#curtain = false
      this.mind.news.hail(CENTRE.x, CENTRE.z, SKY, WATCH, true)
    }
    this.#court(dt)
    this.mind.update(dt)
    this.#turn = this.#scan(this.#turn, SPOTTED, false)
    this.#peek = this.#scan(this.#peek, people.length, true)
    const zoom = (Math.tan((camera.fov * Math.PI) / 360) / 0.4142) * (quality.mobile || quality.tier === 'low' ? 1.7 : 1)
    const { crowd } = this
    for (let i = 0; i < people.length; i++) if (people[i].mode !== 'off') this.#draw(people[i], dt, zoom)
    if (this.#stale) {
      this.#stale = false
      crowd.begin()
      for (let i = 0; i < people.length; i++) if (people[i].shown) crowd.push(people[i].row, people[i].level, this.#kits[i], this.#full[i])
      crowd.end()
    }
    if (this.drawn) crowd.board.flush()
    this.milliseconds += (performance.now() - began - this.milliseconds) * 0.04
  }

  #court(dt: number) {
    const { position, speed } = this.#ctx.car
    const dx = this.x - position.x
    const dz = this.z - position.z
    if (Math.abs(speed) > 1 || dx * dx + dz * dz < POSED * POSED) return
    this.#wave -= dt
    if (this.#wave > 0) return
    this.#wave = 0.25 + 0.5 * this.mind.luck()
    this.mind.news.court(this.x, this.z)
  }

  applaud(x = this.#ctx.car.position.x, z = this.#ctx.car.position.z) {
    this.mind.news.applaud(x, z)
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
