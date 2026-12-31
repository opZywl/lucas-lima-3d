import { Group, type SkinnedMesh } from 'three/webgpu'
import { magic, type MagicName } from '../audio/magic.ts'
import { Sight } from '../core/sight.ts'
import { damp } from '../happenings/ease.ts'
import { shell } from '../happenings/rules/shells.ts'
import { Sparks } from '../happenings/sparks.ts'
import { Glow, HALO, POOL } from '../hunt/draw/glow.ts'
import { PACE } from '../physics/pace.ts'
import { loadMoulds } from '../shores/gear.ts'
import type { Frame, Vec3Like } from '../types.ts'
import type { World } from '../world/world.ts'
import { Act } from './act.ts'
import { Aloft } from './aloft/aloft.ts'
import type { Guest } from './aloft/flock.ts'
import { Lights } from './aloft/lights.ts'
import { BOOK, type SpellId } from './book.ts'
import { Card } from './card.ts'
import { Dome } from './dome/dome.ts'
import { Ghosts } from './draw/ghosts.ts'
import { Ribbon } from './draw/ribbon.ts'
import { hueAt, tint, type Tint } from './draw/tones.ts'
import { Trail } from './draw/trail.ts'
import { Wood, type Mould, type Part, type Plan, type Stem } from './draw/wood.ts'
import { Dye } from './dye.ts'
import { Mirrors } from './mirrors/mirrors.ts'
import { Charm } from './rules/charm.ts'
import type { Pedals } from './rules/hold.ts'
import { spellOf, TALL, Wand, type Crew, type Spot, type Visitor, type WandId } from './wands.ts'

const LAND = { west: 134, east: 368, north: -216, south: 206 }
const REACH = 300
const SHARDS = ['storm_volt', 'storm_fire', 'storm_ice'] as const
const SHARD_TONES = ['#ffe45c', '#ff7a3c', '#a8f0ff'].map(tint)
const VIOLET = tint('#b48cff')
const CLIMBS = [0.75, 1, 1.26]
const GLOBE = shell('globe', 30)
const VOICES: Record<WandId, MagicName> = { float: 'spellFloat', clone: 'spellClone', hue: 'spellHue', jump: 'spellJump', feather: 'spellFeather', turbo: 'spellTurbo', storm: 'spellStorm' }

interface Point {
  id: WandId
  region: string
  at: Spot
  yaw: number
}

interface Post extends Point {
  wand: Wand
  stems: Stem[]
  tone: Tint
}

const planOf = ({ id, yaw }: Point): Plan[] => {
  if (id === 'storm') return [...SHARDS.map((part) => ({ part, yaw, tall: TALL.storm, motes: 0, wide: 0 })), { part: 'storm_orb', name: 'name_storm', yaw, tall: TALL.storm, motes: 40, wide: 1.7, beside: 1.9 }]
  return [{ part: id, name: `name_${id}`, yaw, tall: TALL[id], motes: 20, wide: 0.86, beside: 0.95, rainbow: id === 'hue', pale: id === 'feather' }]
}

export class Spells {
  readonly group = new Group()
  readonly charm: Charm
  readonly act: Act
  readonly posts: Post[] = []
  readonly mirrors: Mirrors | null
  readonly aloft: Aloft | null
  readonly lights: Lights | null
  readonly dome: Dome | null
  milliseconds = 0
  awake = false
  #world: World
  #wood: Wood
  #ribbon = new Ribbon()
  #trail = new Trail()
  #glow = new Glow(64)
  #sparks = new Sparks(190)
  #ghosts: Ghosts
  #card: Card
  #sight = new Sight()
  #visitor: Visitor & Guest = { x: 0, y: -900, z: 0, speed: 0, pace: 0, able: false }
  #time = 0
  #struck: (() => void) | undefined
  #off: (() => void)[] = []
  #crew: Crew = {
    rise: ({ at: [x, y, z] }, shard) => magic.play('drumTap', { position: { x, y, z }, volume: 1.3, rate: CLIMBS[shard] }),
    swing: ({ tip }) => magic.play('broomSwish', { position: tip, volume: 1, rate: 0.82 }),
    chant: ({ id }) => magic.play(VOICES[id], { position: this.#world.engine.ctx.car.position }),
    sign: (wand) => this.#sign(wand),
    strike: (wand) => this.#strike(wand)
  }

  static async create(world: World) {
    const [moulds, mirrors, aloft, lights, dome] = await Promise.all([loadMoulds<Part>(world.engine.ctx.assets, 'spells/wands.bin'), Mirrors.create(world), Aloft.create(world), Lights.create(world), Dome.create(world)])
    return new Spells(world, moulds, mirrors, aloft, lights, dome)
  }

  private constructor(world: World, moulds: Map<Part, Mould>, mirrors: Mirrors | null, aloft: Aloft | null, lights: Lights | null, dome: Dome | null) {
    this.#world = world
    this.mirrors = mirrors
    this.aloft = aloft
    this.lights = lights
    this.dome = dome
    this.group.name = 'spells'
    const points = world.regions.points('wand').map((point) => ({ id: (point as unknown as { spell: WandId }).spell, region: point.region, at: point.at as Spot, yaw: point.yaw ?? 0 })) as Point[]
    const plans = points.map(planOf)
    this.#wood = new Wood(moulds, [...plans.flat(), { tall: 2.5, motes: 34, wide: 2.3 }])
    let row = 0
    points.forEach((point, i) => {
      const stems = this.#wood.stems.slice(row, (row += plans[i].length))
      const { root, pose, tone, run } = stems[stems.length - 1]
      const dye: Tint = point.id === 'storm' ? [...VIOLET] : tint(BOOK[point.id].tone)
      tone.set(...dye, 1)
      stems.slice(0, -1).forEach((stem, k) => stem.tone.set(...SHARD_TONES[k], 1))
      this.posts.push({ ...point, stems, tone: dye, wand: new Wand(point.id, point.at, point.yaw, { root, pose, tone, run }) })
    })
    const { car, audio, ui, vehicle } = world
    this.charm = new Charm(vehicle, { landed: (last) => this.act.landed(last), ended: (id) => this.act.end(id), fetched: () => audio.play('leap', { volume: 0.7, rate: 0.9 }) })
    this.#ghosts = new Ghosts(car.group.getObjectByName('car_body_far') as SkinnedMesh)
    this.#card = new Card(ui)
    const { wardrobe } = ui.achievements
    this.act = new Act(world, this.charm, this.#wood.stems[row], this.#trail, this.#ghosts, new Dye(car, () => wardrobe.get(wardrobe.worn.paint)), this.#card, this.#sparks)
    for (const { wand } of this.posts) wand.asleep = wand.id === 'storm'
    this.group.add(this.#wood.mesh, this.#ribbon.mesh, this.#trail.mesh, this.#glow.mesh, this.#sparks.mesh, this.#ghosts.group)
    if (mirrors) this.group.add(mirrors.group)
    if (aloft) this.group.add(aloft.books.mesh)
    if (lights) this.group.add(lights.lanterns.mesh)
    if (dome) this.group.add(dome.shield.mesh, dome.blooms.mesh, dome.bubbles.mesh)
    this.#listen()
  }

  #listen() {
    const { events, car } = this.#world.engine.ctx
    const quit = () => {
      this.charm.stop()
      this.act.halt()
    }
    this.#off = [
      events.on('travel', quit),
      events.on('respawn', quit),
      events.on('horn', () => {
        for (const { wand } of this.posts) if (wand.gap(car.position) < 8) wand.shiver()
      }),
      events.on('crash', ({ position, force }) => {
        for (const { wand } of this.posts) if (wand.gap(position) < 5) wand.nudge(position.x, position.z, 3 + force * 9)
      }),
      events.on('boom', ({ position, radius }) => {
        for (const { wand } of this.posts) if (wand.gap(position) < radius + 14) wand.nudge(position.x, position.z, 6)
      })
    ]
  }

  steer(input: Pedals, free: boolean) {
    this.charm.steer(input, free)
  }

  cast(id: SpellId, seconds?: number) {
    if (!this.charm.cast(id, seconds)) return false
    this.act.begin(id)
    return true
  }

  wake(id: 'storm', seconds = 20, struck?: () => void) {
    const post = this.posts.find(({ wand }) => wand.id === id)
    if (!post || post.wand.woken || !this.#world.regions.ready.has(post.region)) return false
    this.#struck = struck
    post.wand.wake(seconds)
    return true
  }

  #sign({ id, tip }: Wand) {
    const { car, camera } = this.#world.engine.ctx
    const { x, y, z } = car.position
    const post = this.posts.find(({ wand }) => wand.id === id)!
    this.#ribbon.draw({ sign: id, x: tip.x + (x - tip.x) * 0.42, y: Math.max(y + 2.7, tip.y * 0.5 + (y + 2.7) * 0.5), z: tip.z + (z - tip.z) * 0.42, size: id === 'storm' ? 3 : 1.3, tone: post.tone, rainbow: id === 'hue' }, camera.position, car.position)
  }

  #strike({ id, tip }: Wand) {
    const spell = spellOf(id)
    if (!spell) return this.#storm(tip)
    if (this.cast(spell)) this.#world.engine.ctx.events.emit('wonder', { id: 'wands', part: spell })
  }

  #storm({ x, y, z }: Vec3Like) {
    SHARD_TONES.forEach((tone, i) => this.#sparks.burst(x, y, z, GLOBE, { reach: 6 + i * 3, life: 1.1 + i * 0.25, size: 0.5, colors: [tone, tone, VIOLET] }))
    this.#world.blast?.show.ring(x, y, z, 11, 0.8, VIOLET)
    this.aloft?.call({ x, y, z })
    this.#struck?.()
  }

  #call(visitor: Visitor) {
    let best: Wand | null = null
    for (const { wand } of this.posts) {
      if (wand.casting) return
      if (wand.ready(visitor) && (!best || wand.gap(visitor) < best.gap(visitor))) best = wand
    }
    best?.start(visitor)
  }

  update(frame: Frame) {
    const began = performance.now()
    const world = this.#world
    const { camera, car } = world.engine.ctx
    const eye = camera.position
    const gap = Math.hypot(Math.max(0, LAND.west - eye.x, eye.x - LAND.east), Math.max(0, LAND.north - eye.z, eye.z - LAND.south))
    this.awake = gap < REACH || this.charm.id !== null || this.mirrors?.passage.stage === 'away'
    this.group.visible = this.awake
    if (!this.awake) return
    const dt = Math.min(frame.dt, 0.1)
    this.#time += dt
    const visitor = this.#visitor
    visitor.x = car.position.x
    visitor.y = car.position.y
    visitor.z = car.position.z
    visitor.speed = Math.abs(car.speed)
    visitor.pace = Math.hypot(car.velocity.x, car.velocity.z) / PACE
    visitor.able = world.started && !world.paused && !world.vehicle.ride && !world.vehicle.wrecked
    this.#wood.keep()
    this.#sight.aim(camera)
    this.#glow.begin(eye, this.#sight)
    this.#call(visitor)
    const { ready } = world.regions
    for (const post of this.posts) this.#tend(post, dt, visitor, ready.has(post.region))
    this.act.update(dt, this.#time, this.#glow)
    this.mirrors?.update(dt, eye, this.#sight)
    this.aloft?.update(dt, eye, this.#sight, visitor, this.#glow)
    this.lights?.update(dt, eye, this.#sight, visitor)
    this.dome?.update(dt, eye, this.#sight, visitor)
    this.#ribbon.update(dt)
    this.#sparks.step(dt)
    this.#glow.end()
    this.#wood.flush(eye, this.#sight)
    this.milliseconds += (performance.now() - began - this.milliseconds) * 0.04
  }

  #mingle(dt: number, woken: boolean, tone: Tint) {
    const goal = woken ? SHARD_TONES[Math.floor(this.#time * 1.5) % SHARD_TONES.length] : VIOLET
    for (let i = 0; i < 3; i++) tone[i] = damp(tone[i], goal[i], 5, dt)
  }

  #tend({ wand, stems, tone }: Post, dt: number, visitor: Visitor, here: boolean) {
    for (const stem of stems) stem.shown = here
    if (!here) return
    if (wand.id === 'hue') hueAt(this.#time * 0.35, tone)
    if (wand.id === 'storm') this.#mingle(dt, wand.woken, tone)
    const last = stems[stems.length - 1]
    last.tone.set(tone[0], tone[1], tone[2], last.tone.w)
    wand.step(dt, this.#time, visitor, this.#crew, this.#world.ui.settings.reduced)
    for (let i = 0; i < stems.length - 1; i++) {
      const stem = stems[i]
      stem.root.copy(last.root)
      stem.pose.copy(last.pose)
      stem.run.copy(last.run)
      wand.shard(i, stem)
    }
    const [r, g, b] = tone
    const { glow, tips, at } = wand
    const big = wand.id === 'storm' ? 2.6 : 1
    for (const { x, y, z } of tips) this.#glow.add(HALO, x, y, z, (0.9 + glow * 0.28) * big, r * glow * 0.3, g * glow * 0.3, b * glow * 0.3)
    this.#glow.add(POOL, at[0], at[1] - 0.45, at[2], (3.6 + glow) * big, r * glow * 0.24, g * glow * 0.24, b * glow * 0.24)
  }

  dispose() {
    for (const off of this.#off) off()
    this.charm.dispose()
    this.mirrors?.dispose()
    this.aloft?.dispose()
    this.lights?.dispose()
    this.dome?.dispose()
    this.#card.dispose()
    for (const part of [this.#wood, this.#ribbon, this.#trail, this.#glow, this.#ghosts]) part.dispose()
    this.group.removeFromParent()
  }
}
