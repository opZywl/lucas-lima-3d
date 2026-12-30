import { Group } from 'three/webgpu'
import type { Biome } from '../biomes/biome.ts'
import type { BiomeData, PointData } from '../biomes/data.ts'
import type { Ctx } from '../core/context.ts'
import type { Engine } from '../core/engine.ts'
import { rest } from '../core/rest.ts'
import { Sight } from '../core/sight.ts'
import type { Frame, Tier, Vec3Like } from '../types.ts'
import { loadPlacements } from '../vegetation/placements.ts'
import { SPECIES as PLANTS } from '../vegetation/species.ts'
import { dyed, warmed } from './data/coats.ts'
import { POPULATION } from './data/population.ts'
import { settle } from './data/settle.ts'
import { Board, LOOKS_AT, PLACE_AT, SPIN_AT, TONES_AT } from './draw/board.ts'
import { Flock } from './draw/flock.ts'
import { openZoo, type Beast, type Zoo } from './draw/zoo.ts'
import { Animal } from './mind/animal.ts'
import { Danger } from './mind/danger.ts'
import { dice } from './mind/dice.ts'
import { Fence } from './mind/fence.ts'
import { Footing } from './mind/footing.ts'
import { Herd } from './mind/herd.ts'
import { move, shove, stand } from './mind/legs.ts'
import { consider, type Senses, type Speeds } from './mind/mind.ts'
import { TRAITS } from './mind/traits.ts'
import { Goat } from './prey/goat.ts'
import { Prey } from './prey/prey.ts'
import { Acting, Show } from './skin/acting.ts'
import { POSES, SPECIES, type AnimalPose, type Seed, type SpeciesId, type Walker } from './types.ts'

const SHARE: Record<Tier, number> = { low: 0.5, medium: 0.75, high: 1, ultra: 1 }
const REACH: Record<Tier, number> = { low: 0.45, medium: 0.7, high: 1, ultra: 1.35 }
const CLOSE: Record<Tier, number> = { low: 0, medium: 5, high: 9, ultra: 14 }
const ROWS: Record<Tier, number> = { low: 24, medium: 40, high: 56, ultra: 72 }
const SHADE: Record<Tier, number> = { low: 0, medium: 45, high: 70, ultra: 90 }
const LOAD_AHEAD = 70
const TERRITORY = 75
const RAISED = 0.45
const FROST = -190
const DRY = -1e5
const BESIDE = 12
const GOATS: Record<Tier, number> = { low: 9, medium: 11, high: 13, ultra: 14 }

const picked = (i: number, share: number) => i === 0 || Math.floor((i + 1) * share) > Math.floor(i * share)

export interface LifeOptions {
  ctx: Ctx
  engine: Engine
}

interface Actor extends Beast {
  acting: Acting
  near: number
}

export class Life {
  company: (() => readonly Walker[]) | null = null
  readonly herds: Herd[] = []
  readonly animals: Animal[] = []
  readonly flock: Flock
  prey: Prey | null = null
  #ctx: Ctx
  #zoo: Zoo
  #root: Group
  #board: Board
  #fence = new Fence()
  #footing: Footing
  #danger = new Danger()
  #senses: Senses
  #actors = new Map<SpeciesId, Actor>()
  #busy = false
  #shows = new Map<Animal, Show>()
  #sight = new Sight()
  #tick = 0
  #dogs = 0
  #close = 1
  #crowd = 0
  #known = new Set<string>()
  #off: (() => void)[]
  #gone = false

  static async create({ ctx, engine }: LifeOptions): Promise<Life> {
    const zoo = await openZoo(ctx.assets)
    const root = new Group()
    root.name = 'life'
    const life = new Life(ctx, zoo, root)
    await life.#open()
    await engine.enter(root)
    return life
  }

  private constructor(ctx: Ctx, zoo: Zoo, root: Group) {
    const { tier } = ctx.quality
    this.#ctx = ctx
    this.#zoo = zoo
    this.#root = root
    this.#board = new Board(ROWS[tier])
    this.flock = new Flock(zoo, this.#board, root, SHADE[tier] > 0)
    this.#footing = new Footing(ctx.ground, this.#fence)
    this.#senses = { danger: this.#danger, footing: this.#footing, company: null }
    this.#off = [
      ctx.events.on('horn', () => (this.#danger.horn = 2.2)),
      ctx.events.on('dragon', ({ act, position }) => act === 'roar' && this.#fright(position, 170, 9)),
      ctx.events.on('boom', ({ position, radius }) => this.#fright(position, 16 + radius * 3, 3))
    ]
  }

  async #open() {
    const { assets, quality } = this.#ctx
    const ids = await assets.json<string[]>('biomes/index.json').catch(() => [] as string[])
    const packs = (await Promise.all(ids.map((id) => assets.json<BiomeData>(`biomes/${id}.json`).catch(() => null)))).filter((pack) => pack !== null)
    for (const pack of packs) {
      this.#fence.build(pack.colliders)
      await rest()
    }
    await this.#trunks()
    this.prey = new Prey(this.#ctx.ground, this.#fence, GOATS[quality.tier])
    this.animals.push(...this.prey.goats)
    this.herds.push(this.prey.herd)
    this.prey.seen = (x, y, z) => this.#watched(x, y, z)
    this.prey.moved = (goat) => {
      const show = this.#shows.get(goat)
      if (show && show.row >= 0) this.#place(goat, this.#board.start(show.row))
    }
    const brought = packs.flatMap((pack) => pack.points.filter((point) => point.name === 'animal'))
    const random = dice(41)
    const share = SHARE[quality.tier]
    for (const band of POPULATION) {
      const taken = brought.some((point) => point.kind === band.id && Math.hypot(point.at[0] - band.x, point.at[2] - band.z) < TERRITORY)
      if (taken) continue
      const poses = band.poses.filter((_, i) => i >= band.poses.length - (band.young ?? 0) || picked(i, share))
      this.#gather(settle({ ...band, poses }, this.#footing, random), 'wild')
      await rest()
    }
  }

  #fright(at: Vec3Like, reach: number, seconds: number) {
    const { prey } = this
    if (prey && Math.hypot(prey.x - at.x, prey.z - at.z) < reach) prey.scare(at.x, at.z, seconds)
  }

  #watched(x: number, y: number, z: number) {
    const { camera, car, quality } = this.#ctx
    if (Math.hypot(x - car.position.x, z - car.position.z) < BESIDE) return true
    return Math.hypot(x - camera.position.x, z - camera.position.z) < TRAITS.goat.view * REACH[quality.tier] && this.#sight.sees(x, y, z, 3)
  }

  async #trunks() {
    const plants = await loadPlacements(this.#ctx).catch(() => ({}))
    let count = 0
    for (const [name, rows] of Object.entries(plants)) {
      const { trunkRadius, kind } = PLANTS[name as keyof typeof PLANTS]
      if (kind !== 'tree' || !trunkRadius) continue
      for (let i = 0; i < rows.length; i += 6) {
        this.#fence.post(rows[i], rows[i + 1] - 0.5, rows[i + 2], Math.max(0.12, trunkRadius * rows[i + 4]), 4)
        if (++count % 256 === 0) await rest()
      }
    }
  }

  #gather(seeds: Seed[], region: string) {
    if (!seeds.length) return
    const { ground } = this.#ctx
    const animals = seeds.map((seed, i) => {
      const raised = seed.y !== undefined && seed.pose !== 'swim' && seed.y - ground.height(seed.x, seed.z) > RAISED
      const animal = new Animal(seed, i, raised ? seed.y! : NaN)
      animal.y = raised ? seed.y! : ground.height(seed.x, seed.z)
      return animal
    })
    this.animals.push(...animals)
    this.herds.push(new Herd(animals, region))
  }

  add(biome: Biome): void {
    const { id, points } = biome.data
    if (this.#known.has(id)) return
    this.#known.add(id)
    const groups: { id: SpeciesId; seeds: Seed[] }[] = []
    for (const point of points) {
      const seed = this.#seed(point)
      if (!seed) continue
      const near = groups.find((group) => group.id === seed.id && group.seeds.some((other) => Math.hypot(other.x - seed.x, other.z - seed.z) < 16))
      if (near) near.seeds.push(seed)
      else groups.push({ id: seed.id, seeds: [seed] })
    }
    const share = SHARE[this.#ctx.quality.tier]
    for (const { seeds } of groups) this.#gather(seeds.length < 3 ? seeds : seeds.filter((seed, i) => seed.crown || picked(i, share)), id)
  }

  #seed(point: PointData): Seed | null {
    const kind = point.kind as SpeciesId
    if (point.name !== 'animal' || !SPECIES.includes(kind)) return null
    const pose = POSES.includes(point.pose as AnimalPose) ? (point.pose as AnimalPose) : 'stand'
    const radius = point.radius ?? 2
    return { id: kind, x: point.at[0], y: point.at[1], z: point.at[2], yaw: point.yaw, pose, radius, crown: point.crown === true || (kind === 'reindeer' && radius < 1) }
  }

  async #summon(id: SpeciesId) {
    if (this.#busy || this.#actors.has(id)) return
    this.#busy = true
    const beast = this.#zoo.meta.species[id]
    const acting = await Acting.create(id, beast)
    if (!this.#gone) this.#actors.set(id, { ...beast, acting, near: 8 + (beast.box[5] - beast.box[2]) * TRAITS[id].size * 9 })
    this.#busy = false
  }

  #live(a: Animal, dt: number, herd: Herd, speeds: Speeds, time: number) {
    if (herd.keeper) return herd.keeper.live(a, dt, this.#senses, speeds, time)
    consider(a, dt, herd, this.#senses, speeds)
    move(a, dt, this.#footing, herd)
    shove(a, this.#danger, dt)
    stand(a, dt, this.#footing, time)
  }

  #show(a: Animal, index: number, bones: number) {
    let show = this.#shows.get(a)
    if (!show) {
      const coat = a instanceof Goat ? a.coat : a.id === 'dog' ? this.#dogs++ : index
      show = new Show(bones, a.random(), dyed(a.id, coat, a.tint, a.homeZ < FROST, a.random))
      this.#shows.set(a, show)
    }
    if (show.row < 0) {
      show.row = this.#board.take(show.tones)
      show.sheen = 0
    }
    return show
  }

  #draw(a: Animal, index: number, { acting, parts, near }: Actor, distance: number, fade: number, dt: number, time: number) {
    const show = this.#show(a, index, acting.rig.count)
    if (show.row < 0) return
    const fresh = show.seen !== this.#tick - 1
    show.near = distance < near * this.#close * (show.near ? 1.08 : 0.94)
    const { data } = this.#board
    const start = this.#board.start(show.row)
    const lazy = fresh || distance < 40 ? 0 : distance < 80 ? 1 : 3
    if (((this.#tick + index) & lazy) === 0) {
      acting.pose(a, show, dt * (lazy + 1), time)
      acting.puppet.solve(data, start)
    }
    show.seen = this.#tick
    if (a instanceof Goat && a.sheen !== show.sheen) warmed(show.tones, (show.sheen = a.sheen), data, start + TONES_AT * 4)
    this.#place(a, start)
    data[start + PLACE_AT * 4 + 3] = a.scale * a.shrink * fade
    const at = start + LOOKS_AT * 4
    data[at] = show.shut
    data[at + 1] = a.wet > 0.05 ? Math.max(DRY, this.#ctx.ground.water(a.x, a.z)) : DRY
    data[at + 2] = a.wet
    data[at + 3] = distance < SHADE[this.#ctx.quality.tier] ? 1 : 0
    if (show.near) this.#crowd++
    const level = show.near ? 0 : 1
    this.flock.push(show.row, parts.body[level])
    this.flock.push(show.row, parts[a.crown ? 'crown' : 'plain'][level])
  }

  #place(a: Animal, start: number) {
    const { data } = this.#board
    const cy = Math.cos(a.yaw / 2)
    const sy = Math.sin(a.yaw / 2)
    const cx = Math.cos(a.pitch / 2)
    const sx = Math.sin(a.pitch / 2)
    const lean = a.roll - a.spin * Math.min(a.speed, 5) * 0.018
    const cz = Math.cos(lean / 2)
    const sz = Math.sin(lean / 2)
    let at = start + PLACE_AT * 4
    data[at] = a.x
    data[at + 1] = a.y + a.air
    data[at + 2] = a.z
    at = start + SPIN_AT * 4
    data[at] = cy * sx * cz + sy * cx * sz
    data[at + 1] = sy * cx * cz - cy * sx * sz
    data[at + 2] = cy * cx * sz - sy * sx * cz
    data[at + 3] = cy * cx * cz + sy * sx * sz
  }

  update(frame: Frame): void {
    const { camera, car, quality } = this.#ctx
    const { position: eye } = camera
    const { dt, time } = frame
    this.#tick++
    this.#danger.read(car, dt)
    this.prey?.tick(dt)
    this.#senses.company = this.company
    this.#sight.aim(camera)
    this.#crowd = 0
    const zoom = Math.tan((camera.fov * Math.PI) / 360) / 0.4142
    const reach = REACH[quality.tier]
    this.flock.begin()
    for (const herd of this.herds) {
      const view = TRAITS[herd.id].view * reach
      const away = Math.hypot(herd.x - eye.x, herd.z - eye.z) - herd.reach
      const actor = this.#actors.get(herd.id)
      if (!actor && away < view + LOAD_AHEAD) void this.#summon(herd.id)
      if (!actor || away > view) {
        if (herd.skipped >= 0) this.#rest(herd)
        continue
      }
      herd.alarm = Math.max(0, herd.alarm - dt)
      const seen = this.#sight.sees(herd.x, herd.y + 0.5, herd.z, herd.reach + 9)
      const watchful = seen || Math.hypot(herd.x - this.#danger.x, herd.z - this.#danger.z) < herd.reach + 45
      herd.skipped = Math.max(0, herd.skipped) + dt
      if (!watchful && herd.skipped < 0.12) continue
      const step = Math.min(herd.skipped, 0.15)
      herd.skipped = 0
      for (let i = 0; i < herd.animals.length; i++) {
        const a = herd.animals[i]
        this.#live(a, step, herd, actor.acting.speeds, time)
        if (!seen || a.shrink <= 0) continue
        const distance = Math.hypot(a.x - eye.x, a.y - eye.y, a.z - eye.z)
        const fade = Math.min(1, (view - distance) / (view * 0.08))
        if (fade <= 0 || !this.#sight.sees(a.x, a.y + 0.4, a.z, distance < 60 ? 6 : 1.5)) continue
        this.#draw(a, i, actor, distance * zoom, fade, step, time)
      }
    }
    this.#sweep()
    const budget = CLOSE[quality.tier]
    this.#close = Math.min(1, Math.max(budget ? 0.12 : 0, this.#crowd > budget ? this.#close * 0.94 : this.#close * 1.01))
    this.flock.end()
    if (this.flock.chunks) this.#board.flush()
  }

  #rest(herd: Herd) {
    herd.skipped = -1
    for (const a of herd.animals) this.#leave(this.#shows.get(a))
  }

  #leave(show: Show | undefined) {
    if (!show || show.row < 0) return
    this.#board.release(show.row)
    show.row = -1
  }

  #sweep() {
    if (this.#tick % 30) return
    for (const show of this.#shows.values()) if (this.#tick - show.seen >= 30) this.#leave(show)
  }

  dispose(): void {
    this.#gone = true
    for (const off of this.#off) off()
    this.flock.dispose()
    this.#board.dispose()
    this.#root.removeFromParent()
  }
}
