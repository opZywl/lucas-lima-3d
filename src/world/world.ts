import * as THREE from 'three/webgpu'
import { smoothstep, texture } from 'three/tsl'
import { GameAudio } from '../audio/audio'
import { boresOf } from '../audio/hollow'
import { Blast } from '../blast/blast'
import { CHEER } from '../blast/regrow'
import { CameraRig } from '../camera/rig'
import { CarVisual } from '../car/visual'
import { Content } from '../content/content'
import { Engine } from '../core/engine'
import type { Events } from '../core/events'
import { again } from '../core/net'
import { tempo } from '../core/tempo'
import { hush, lend, rest, workDuring } from '../core/rest'
import { saveTier } from '../core/quality'
import { uTime } from '../core/uniforms'
import { Game } from '../game/game'
import type { Happenings } from '../happenings/happenings'
import type { Input } from '../input/input'
import type { Life } from '../life/life'
import { People } from '../people/people'
import type { PeoplePlan, PoseId } from '../people/types'
import { clearLanes, runways } from '../physics/runway'
import { Vehicle, type Spot } from '../physics/vehicle'
import { Opening } from '../opening/opening'
import { Physics } from '../physics/world'
import type { Progress } from '../progress/progress'
import type { Rails } from '../rails/rails'
import { CLEARINGS as GLADE, LAWNS as YARD } from '../hunt/camp/site'
import type { Gloam } from '../gloam/gloam'
import type { Skies } from '../skies/skies'
import type { Spells } from '../spells/spells'
import type { Hunt } from '../hunt/hunt'
import type { Lair } from '../lair/lair'
import { clearPeak } from '../lair/woods'
import type { Ether } from '../ether/ether'
import type { Sanctuary } from '../sanctuary/sanctuary'
import { CLEARINGS, LAWNS } from '../shores/rules/lawns'
import type { Shores } from '../shores/shores'
import { depthOf } from '../sky/woods'
import { BIOMES, type BiomeId, type Frame, type Portfolio, type Text, type Tier } from '../types'
import { leafTone } from '../core/palette'
import { PAINT } from '../terrain/maps'
import { mow } from '../terrain/mow'
import { turfTone } from '../terrain/terrain'
import type { Ui } from '../ui/ui'
import { readyMap } from '../ui/views/map'
import { Grass } from '../vegetation/grass'
import { loadPlacements, mergePlacements } from '../vegetation/placements'
import { SPECIES } from '../vegetation/species'
import { Vegetation } from '../vegetation/vegetation'
import { clearVerge } from '../vegetation/verge'
import { riverCurrent } from '../water/flow'
import type { Weather } from '../weather/weather'
import type { Wings } from '../wings/wings'
import { deckOver } from './deck'
import { Mirror } from './mirror'
import { Pace } from './pace'
import { Regions } from './regions'
import { arrival } from './travel/arrivals'
import { chartOf, stopsOf } from './travel/chart'
import { Gaze } from './travel/gaze'
import { Souls } from './travel/souls'
import { Trunks } from './trunks'

export interface WorldOptions {
  canvas: HTMLCanvasElement
  events: Events
  ui: Ui
  input: Input
  portfolio: Portfolio
  webgl?: boolean
  tier?: Tier
  at?: Spot & { biome?: BiomeId }
  progress: (ratio: number, label: Text) => void
}

export interface Part {
  update(frame: Frame): void
  dispose?(): void
}

interface Job {
  label: Text
  weight: number
  run: () => Promise<unknown>
}

const HOME: Record<BiomeId, Spot> = {
  lucas: { x: 0, z: 62, yaw: 0 },
  natal: { x: 0, z: -282, yaw: 0 },
  praia: { x: 20, z: 276, yaw: Math.PI },
  serra: { x: -282, z: 8, yaw: Math.PI / 2 },
  mistico: { x: 193, z: 5.4, yaw: -2.443 }
}
const POSES: Record<string, PoseId> = { sit_ground: 'sitGround', laptop: 'sit', lean: 'idle', sweep: 'idle' }
const STRETCH = { near: 0.82, normal: 1, far: 1.32 }
const RESUME = 'lucas-lima-3d:resume'
const HALFWAY = 0.4
const LETTERS = 21
const LATE = 0.62
const GLIDE = 2.7
const FREE = 420
const PATIENCE = 12000
const HOLD = 400
const DEEP = 0.15
const SOON = 60
const EAGER = 40
const LEAD = 4
const PONDER = 1500
const TARDY = ['lair', 'ilheu', 'sanctuary']
const LOFTY = 3
const BESIDE = 130
const START: Spot = { x: 0.2, z: 61, yaw: 0.02 }

export class World {
  readonly engine: Engine
  readonly physics: Physics
  readonly vehicle: Vehicle
  readonly regions: Regions
  readonly rig: CameraRig
  readonly pace: Pace
  readonly ui: Ui
  readonly input: Input
  readonly parts: Part[] = []
  readonly car: CarVisual
  readonly game: Game
  readonly opening: Opening
  readonly audio: GameAudio
  people: People | null = null
  life: Life | null = null
  plants: Vegetation | null = null
  grass: Grass | null = null
  content: Content | null = null
  weather: Weather | null = null
  wings: Wings | null = null
  shores: Shores | null = null
  hunt: Hunt | null = null
  sanctuary: Sanctuary | null = null
  ether: Ether | null = null
  lair: Lair | null = null
  gloam: Gloam | null = null
  spells: Spells | null = null
  skies: Skies | null = null
  rails: Rails | null = null
  blast: Blast | null = null
  progress: Progress | null = null
  happenings: Happenings | null = null
  started = false
  paused = false
  near: Promise<void> = Promise.resolve()
  whole: Promise<void> = Promise.resolve()
  sea: Promise<void> = Promise.resolve()
  #trunks: Trunks | null = null
  #portfolio: Portfolio
  #gaze = new Gaze(this)
  #busy = false
  #again: ReturnType<typeof setTimeout> | undefined
  #staged = false
  #first: BiomeId = 'lucas'
  #tell: (share: number, label: Text) => void = () => {}
  #full = false
  #unpaved = 0
  #close = () => {}
  #calm: Promise<void> = Promise.resolve()
  #view: CameraRig['view'] = 'chase'
  #mirror: Mirror

  static async create(options: WorldOptions) {
    const { canvas, events, ui, input, webgl, tier, portfolio, progress } = options
    const at = options.at ?? World.#resume()
    const first = at?.biome ?? 'lucas'
    const start: Spot = at ?? HOME[first]
    workDuring('loading')
    progress(0.05, { en: 'raising the island', pt: 'erguendo a ilha' })
    const engine = await Engine.create({ canvas, events, start: [start.x, start.z], first, webgl, tier })
    const { ctx, ground } = engine
    progress(0.24, { en: 'checking the tires', pt: 'calibrando os pneus' })
    const solids = Physics.create({ ground, events })
    const car = await CarVisual.create(ctx)
    ctx.scene.add(car.group)
    const land = engine.warm(ctx.scene, 0)
    const physics = await solids
    const { heights, samples, size } = ground
    physics.setTerrain({ heights, columns: samples, rows: samples, sizeX: size, sizeZ: size })
    const regions = await Regions.create(engine, physics)
    const world = new World(engine, physics, regions, ui, input, car, portfolio)
    const spawn = at ? start : first === 'lucas' ? { ...START, y: engine.ground.height(START.x, START.z) + 0.6 } : world.spawn(first)
    world.#staged = !at && first === 'lucas'
    engine.climate.settle(spawn.x, spawn.z)
    world.#first = first
    world.#tell = (share, label) => {
      progress(HALFWAY + share * (1 - HALFWAY), label)
      world.opening.progress(share)
    }
    progress(0.36, { en: 'building the plaza', pt: 'montando a praça' })
    if (!world.#staged) await regions.settle(spawn.x, spawn.z)
    world.vehicle.respawn(spawn)
    physics.update(1 / 60)
    world.rig.snap(ctx.car)
    engine.focus.copy(ctx.car.position)
    world.opening.settle()
    const lit = Promise.all([land, engine.enter(world.opening.stand!.mesh, 0)]).then(() => engine.settle())
    world.near = new Promise((done) => (world.#close = done))
    world.whole = world.#build(first)
    world.whole.catch(() => {})
    await lit
    return world
  }

  static #resume(): (Spot & { biome?: BiomeId }) | undefined {
    try {
      const saved = sessionStorage.getItem(RESUME)
      sessionStorage.removeItem(RESUME)
      return saved ? JSON.parse(saved) : undefined
    } catch {
      return undefined
    }
  }

  private constructor(engine: Engine, physics: Physics, regions: Regions, ui: Ui, input: Input, car: CarVisual, portfolio: Portfolio) {
    this.engine = engine
    this.physics = physics
    this.regions = regions
    this.ui = ui
    this.input = input
    this.car = car
    this.#portfolio = portfolio
    const { ctx, water, layout, ground, climate } = engine
    this.vehicle = new Vehicle(physics, ctx.car)
    this.rig = new CameraRig(ctx.camera, ground)
    this.opening = new Opening(engine, car.group)
    this.rig.obstacle = (from, to) => physics.clearance(from, to, 'camera')
    this.rig.cabin = car.body.matrix
    this.pace = new Pace(engine)
    physics.setWaves((x, z) => water.height(x, z, uTime.value) - ground.water(x, z), riverCurrent(layout))
    physics.roads = Object.values(layout.roads).map(({ points }) => points)
    this.rig.tide = (x, z) => physics.water.height(x, z)
    this.#mirror = new Mirror(ctx.camera, ground, (from, to, filter) => physics.clearance(from, to, filter))
    this.game = new Game({ ctx, ui, input, physics, portfolio, points: (name) => regions.points(name) })
    this.audio = new GameAudio({ events: ctx.events, camera: ctx.camera, hollows: [...layout.tunnels, ...boresOf(layout.rails)], woods: (x, z) => depthOf(layout.woods, x, z), mere: layout.meres[0], sounds: [...regions.points('sound'), ...regions.points('dome')], carried: () => this.vehicle.ride !== null })
    this.audio.music = false
    this.parts.push(this.game, { update: (frame) => this.audio.update(frame, ctx.car, climate), dispose: () => this.audio.dispose() })
    this.#listen(ctx.events)
    engine.onFrame((frame) => this.#tick(frame))
  }

  spawn(biome: BiomeId): Spot {
    const point = this.regions.points('spawn').find((item) => item.region === biome)
    return point ? { x: point.at[0], y: point.at[1] + 0.6, z: point.at[2], yaw: point.yaw } : HOME[biome]
  }

  async #plant() {
    const { engine } = this
    const { ctx, ground, maps, layout } = engine
    const packs = [...this.regions.data.values()]
    const ramps = this.regions.points('ramp')
    const open = runways(ramps, [...packs.flatMap((data) => data.clear ?? []), ...CLEARINGS, ...GLADE])
    const wild = await loadPlacements(ctx, undefined, (name, x, z) => SPECIES[name].kind === 'plant' || !open(x, z, 0.5))
    const placed = mergePlacements(wild as Record<string, Float32Array>, ...packs.map((data) => data.plants))
    clearVerge(placed, SPECIES, layout, (x, z) => ground.height(x, z))
    clearLanes(placed, SPECIES, runways(ramps))
    clearPeak(placed, SPECIES)
    const plants = await Vegetation.create(ctx, placed, { snow: (x, z) => ground.snow(x, z), tone: (name, x, z, dice, warmth) => leafTone(engine.climate.lean(x, z, dice), name, (dice * 7.31) % 1, warmth) })
    await engine.enter(plants.group, 0)
    this.plants = plants
    this.#trunks = new Trunks(this.physics, placed)
    mow(ground, maps, layout.size, [...packs.flatMap((data) => data.mown ?? []), ...LAWNS, ...YARD])
    const layer = (index: number, channel: 'r' | 'g' | 'b') => (xz: any) => maps.paint(xz, index).level(0)[channel]
    const grass = await Grass.create(ctx, {
      heightTexture: maps.height,
      worldSize: layout.size,
      nodes: { color: (xz) => turfTone(maps.climate(xz), (texture as any)(maps.noise, xz.div(31)).level(0).r, (texture as any)(maps.noise, xz.div(217)).level(0).r), height: maps.heightAt, normal: (xz) => maps.normalAt(xz), density: layer(PAINT.c, 'b'), snow: layer(PAINT.light, 'b'), beach: layer(PAINT.b, 'g'), dry: (xz) => smoothstep(0.42, 0.78, (texture as any)(maps.noise, xz.div(217)).level(0).g).mul(0.4) },
      occupied: (x, z) => ground.grass(x, z) > 0.04
    })
    await engine.enter(grass.group, 0)
    this.grass = grass
  }

  async #populate() {
    const plan: PeoplePlan = { walks: [], spots: [] }
    for (const data of this.regions.data.values()) {
      plan.walks.push(...data.walks)
      plan.spots.push(...data.spots.map((spot) => ({ ...spot, pose: POSES[spot.pose] ?? (spot.pose as PoseId) })))
    }
    if (!plan.walks.length && !plan.spots.length) return
    const people = await People.create(this.engine.ctx, plan, (group) => this.engine.enter(group), this.physics.dynamics, true)
    this.physics.addWalkers(people.bodies().length)
    this.people = people
  }

  async #wake() {
    const { engine, regions, parts } = this
    const { Life } = await again(() => import('../life/life'))
    const life = await Life.create({ ctx: engine.ctx, engine })
    life.company = () => this.people?.bodies() ?? []
    if (life.prey) life.prey.hunter = () => this.wings?.beasts?.breu ?? null
    this.life = life
    parts.push(life)
    await regions.invite((biome) => life.add(biome))
  }

  async #soar() {
    const { engine, regions, parts } = this
    const { Wings } = await again(() => import('../wings/wings'))
    const wings = await Wings.create({ ctx: engine.ctx, engine, water: () => this.weather })
    this.wings = wings
    wings.join(this)
    parts.push(wings)
    await regions.invite((biome) => wings.add(biome))
  }

  async #furnish() {
    const { engine, physics, regions, ui } = this
    const { ctx } = engine
    const content = await Content.create({ ctx, engine, physics, portfolio: this.#portfolio, lang: ui.locale.lang })
    content.texts.lang = content.screens.lang = ui.locale.lang
    this.content = content
    this.parts.push(content)
    this.#adopt()
    await regions.invite(async (biome) => {
      await content.add(biome)
      biome.release(ctx.renderer)
    })
  }

  async #breathe() {
    const { engine, regions, game, parts } = this
    const { Weather } = await again(() => import('../weather/weather'))
    const weather = await Weather.create(engine.ctx, engine)
    this.weather = weather
    game.cheer = (at, kind) => weather.celebrate(at, kind)
    parts.push(weather)
    this.#adopt()
    await regions.invite((biome) => weather.add(biome))
  }

  async #join<T extends Part & { group: THREE.Object3D }>(part: Promise<T>, rank?: number) {
    const made = await part
    await this.engine.enter(made.group, rank)
    this.parts.push(made)
    return made
  }

  async #blow() {
    this.blast = await this.#join(Blast.create(this), 0)
  }

  async #moor() {
    const { Shores } = await again(() => import('../shores/shores'))
    this.shores = await this.#join(Shores.create(this))
  }

  async #sail() {
    const { Hunt } = await again(() => import('../hunt/hunt'))
    this.hunt = await this.#join(Hunt.create(this))
  }

  async #shelter() {
    const { Sanctuary } = await again(() => import('../sanctuary/sanctuary'))
    this.sanctuary = await this.#join(Sanctuary.create(this))
  }

  async #dream() {
    const { Ether } = await again(() => import('../ether/ether'))
    this.ether = await this.#join(Ether.create(this))
  }

  async #lay() {
    const { Rails } = await again(() => import('../rails/rails'))
    this.rails = await this.#join(Rails.create(this))
  }

  async #haunt() {
    const { Gloam } = await again(() => import('../gloam/gloam'))
    this.gloam = await this.#join(Gloam.create(this))
  }

  async #flock() {
    const { Skies } = await again(() => import('../skies/skies'))
    this.skies = await this.#join(Skies.create(this))
  }

  async #charm() {
    const { Spells } = await again(() => import('../spells/spells'))
    this.spells = await this.#join(Spells.create(this))
  }

  async #loom() {
    const { Lair } = await again(() => import('../lair/lair'))
    this.lair = await this.#join(Lair.create(this), 0)
  }

  async #voyage() {
    for (const run of [async () => this.lair?.open(), () => this.#lay(), () => this.#dream(), () => this.#sail(), () => this.#shelter(), () => this.#flock(), () => this.#haunt(), () => this.#charm()]) {
      if (this.started) await this.#calm
      await run().catch((error) => console.warn('sea', error))
    }
  }

  async #play() {
    const [{ Progress }, { Happenings }] = await again(() => Promise.all([import('../progress/progress'), import('../happenings/happenings')]))
    this.progress = await this.#join(Progress.create(this))
    this.happenings = await this.#join(Happenings.create(this))
  }

  #stage() {
    return this.#share(0, LATE, [
      { label: { en: 'hanging the signs', pt: 'pendurando as placas' }, weight: 4, run: () => this.#furnish() },
      { label: { en: 'planting the trees', pt: 'plantando as árvores' }, weight: 4, run: () => this.#plant() },
      { label: { en: 'raising the skull', pt: 'erguendo a caveira' }, weight: 1, run: () => this.#loom() },
      { label: { en: 'hiding the bombs', pt: 'escondendo as bombas' }, weight: 2, run: () => this.#blow() }
    ])
  }

  #gathering(gates: Promise<unknown>, crowd: Promise<unknown>): Job[] {
    return [
      { label: { en: 'calling everyone', pt: 'chamando a turma' }, weight: 3, run: () => crowd },
      { label: { en: 'opening the gates', pt: 'abrindo os portões' }, weight: 2, run: () => gates }
    ]
  }

  #following(): Job[] {
    const { engine, regions, audio } = this
    return [
      { label: { en: 'opening the roads', pt: 'abrindo as estradas' }, weight: 2, run: () => regions.load('caminhos') },
      { label: { en: 'tuning the engine', pt: 'afinando o motor' }, weight: 1, run: async () => (await rest(), audio.prepare()) },
      { label: { en: 'calling the wind', pt: 'chamando o vento' }, weight: 3, run: () => this.#breathe() },
      { label: { en: 'waking the animals', pt: 'acordando os bichos' }, weight: 2, run: () => this.#wake() },
      { label: { en: 'hiding the prizes', pt: 'escondendo os prêmios' }, weight: 2, run: () => this.#play() },
      { label: { en: 'inflating the balloons', pt: 'enchendo os balões' }, weight: 2, run: () => this.#moor() },
      { label: { en: 'calling the dragon', pt: 'chamando o dragão' }, weight: 2, run: () => this.#soar() },
      { label: { en: 'painting the sky', pt: 'pintando o céu' }, weight: 2, run: () => this.#skies(this.#first) },
      { label: { en: 'mixing the paints', pt: 'misturando as tintas' }, weight: 2, run: () => Promise.all([engine.rehearse(), engine.rehearse(this.content?.rehearse())]) },
      { label: { en: 'drawing the map', pt: 'desenhando o mapa' }, weight: 1, run: () => readyMap(this.ui, this.ui.element) }
    ]
  }

  #pave() {
    this.#unpaved = Infinity
    return new Promise<void>((close) => {
      const paved = (left: number, handles: readonly number[] = []) => {
        close()
        if (!this.#unpaved) return false
        this.#unpaved = left
        if (!left) {
          this.audio.music = true
          if (this.started) this.#cruise()
        }
        return this.started && this.#mount(handles)
      }
      void this.regions.load('caminhos', 0, paved).then(() => paved(0))
    })
  }

  #mount(handles: readonly number[]) {
    const { engine, vehicle, rig, physics } = this
    const deck = deckOver(engine.layout.bridges, engine.ctx.car)
    if (!deck || !physics.fills(handles, { x: deck.x, y: deck.y - DEEP, z: deck.z })) return false
    vehicle.respawn(deck)
    rig.glide(0.6)
    return true
  }

  #cruise() {
    workDuring('driving')
    void this.engine.skyline.prepare(rest)
  }

  async #trail(jobs: Job[]) {
    for (const { label, run } of jobs) {
      if (this.started) await this.#calm
      await this.regions.arriving
      await run().catch((error) => console.warn(label.en, error))
    }
  }

  async #build(first: BiomeId) {
    const { engine, regions, ui, opening, game } = this
    const gates = engine.enter(game.group)
    const crowd = engine.ctx.assets.gltf(`biomes/${first}.glb`).then(() => this.#populate())
    for (const job of [gates, crowd]) job.catch(() => {})
    const here = this.#staged ? [] : regions.beside(engine.focus.x, engine.focus.z)
    await Promise.all([...[first, ...here].map((id) => regions.load(id, 0)), this.#stage()])
    ui.setWorld(chartOf(this))
    engine.ctx.events.on('turn', () => this.#remark())
    const hurry = engine.quality.mobile || performance.now() > PATIENCE
    await this.#share(LATE, 1, hurry ? this.#gathering(gates, crowd) : [...this.#gathering(gates, crowd), ...this.#following()])
    await engine.pipeline.rehearse()
    if (hurry) await Promise.race([this.#pave(), new Promise((done) => setTimeout(done, HOLD))])
    else this.audio.music = true
    opening.ready()
    this.#close()
    void ui.chart?.pictures.load('top')
    if (hurry) await this.#trail(this.#following())
    this.#full = true
    this.parts.push(new Souls(this), this.#gaze)
    this.sea = this.#voyage()
    void this.sea.then(() => this.happenings?.ahead())
  }

  async #share(from: number, upTo: number, jobs: Job[]) {
    const total = jobs.reduce((sum, { weight }) => sum + weight, 0)
    const open = new Set(jobs)
    let done = 0
    const say = (share: number, { label }: { label: Text }) => this.#tell(from + share * (upTo - from), label)
    say(0, jobs[0])
    await Promise.all(
      jobs.map(async (job) => {
        try {
          await job.run()
        } catch (error) {
          console.warn(job.label.en, error)
        }
        open.delete(job)
        done += job.weight
        const [next = job] = open
        say(done / total, next)
      })
    )
  }

  #adopt() {
    const { audio, content, weather, rig } = this
    const { settings } = this.ui
    const { music, effects, muted, camera } = settings.values
    audio.setVolume('music', music)
    audio.setVolume('effects', effects)
    audio.mute(muted)
    rig.stretch = STRETCH[camera]
    rig.still = this.#mirror.still = settings.reduced
    this.opening.still = settings.reduced
    this.car.still = settings.reduced
    this.vehicle.calm = settings.reduced
    if (this.input.rumble) this.input.rumble.calm = settings.reduced
    if (weather) weather.reduced = settings.reduced
    if (content) content.calm = settings.reduced
  }

  setPortfolio(portfolio: Portfolio) {
    this.#portfolio = portfolio
    this.ui.setPortfolio(portfolio)
    this.game.setPortfolio(portfolio)
    this.content?.setPortfolio(portfolio)
    this.#remark()
  }

  #remark() {
    this.ui.chart?.setPoints(this.game.landmarks, stopsOf(this))
  }

  #listen(events: Events) {
    const { ui, input, rig, vehicle, engine } = this
    events.on('start', () => {
      this.started = true
      hush(3)
      if (this.#unpaved) workDuring('rush')
      else this.#cruise()
      const { opening } = this
      if (this.#staged) opening.at(LETTERS, () => this.#name())
      this.#calm = opening.release()
      rig.view = this.#view
      rig.snap(engine.ctx.car)
      rig.glide(GLIDE, opening.eye, opening.look, opening.fov, true)
    })
    events.on('pause', ({ open }) => (this.paused = open))
    events.on('travel', ({ biome, to }) => void this.travel(biome, to))
    events.on('impact', ({ force }) => rig.kick(Math.min(0.8, force * 0.7)))
    events.on('respawn', () => {
      vehicle.respawn(vehicle.safe)
      rig.snap(engine.ctx.car)
    })
    input.on('camera', () => {
      if (rig.view === 'photo') return
      rig.cycle()
      this.#view = rig.view
    })
    ui.onCapture = () => engine.snapshot()
    ui.onPhotoMode = (active) => {
      rig.view = active ? 'photo' : this.#view
      rig.glide(0.7)
    }
    ui.onStage = (stage) => this.#mirror.show(stage, engine.ctx.car)
    this.#adopt()
    ui.settings.on((values, key) => {
      this.#adopt()
      if (key === 'quality') this.#restart(values.quality === 'auto' ? null : values.quality)
    })
  }

  #name() {
    this.blast?.letters?.cheer()
    setTimeout(() => this.people?.applaud(-0.5, 36.6), CHEER * 1000)
  }

  keep() {
    const { climate, ground, ctx } = this.engine
    const { position, forward } = ctx.car
    const { x, y, z } = position
    const { biome } = climate
    const late = y - Math.max(0, ground.height(x, z)) > LOFTY && TARDY.find((id) => Math.hypot(arrival(id)!.at[0] - x, arrival(id)!.at[1] - z) < BESIDE)
    const spot = late ? this.#land(biome, late) : { x, y: y + 0.4, z, yaw: Math.atan2(-forward.x, -forward.z) }
    try {
      sessionStorage.setItem(RESUME, JSON.stringify({ ...spot, biome }))
    } catch {
      return
    }
  }

  forget() {
    try {
      sessionStorage.removeItem(RESUME)
    } catch {
      return
    }
  }

  #restart(tier: Tier | null) {
    saveTier(tier)
    this.keep()
    clearTimeout(this.#again)
    this.#again = setTimeout(() => location.reload(), PONDER)
  }

  #land(biome: BiomeId, to?: string): Spot {
    const spot = arrival(to)
    if (!spot) return this.spawn(biome)
    const { x, z, yaw, afloat } = spot
    return { x, z, yaw, afloat, y: (spot.y ?? (afloat ? 0 : this.engine.ground.height(x, z))) + 0.3 }
  }

  async travel(biome: BiomeId, to?: string) {
    if (this.#busy) return
    this.#busy = true
    const { engine, regions, vehicle, rig, opening } = this
    const spot = this.#land(biome, to)
    await opening.fold()
    engine.blind = true
    workDuring('loading')
    const patience = new Promise((done) => setTimeout(done, 12000))
    await Promise.race([Promise.all([regions.load(biome), engine.sky.load(biome), ...regions.around(spot.x, spot.z).map((id) => regions.load(id))]), patience])
    await regions.settle(spot.x, spot.z)
    vehicle.respawn(spot)
    this.physics.update(1 / 60)
    opening.settle()
    engine.climate.settle(spot.x, spot.z)
    rig.snap(engine.ctx.car)
    this.#gaze.turn(arrival(to))
    engine.blind = false
    await new Promise((done) => setTimeout(done, 160))
    workDuring('driving')
    void opening.unfold()
    await new Promise((done) => setTimeout(done, FREE))
    this.#busy = false
  }

  #steer() {
    const { input, vehicle, started, paused } = this
    const free = started && !paused && !this.#busy && input.mode === 'drive'
    if (free) vehicle.setInput(input)
    else vehicle.setInput({ throttle: 0, brake: 0, steer: 0, handbrake: 1, boost: false })
    this.spells?.steer(vehicle.input, free)
  }

  #rescue() {
    const { car, events } = this.engine.ctx
    if (car.position.y < -18) events.emit('respawn')
  }

  #watch(frame: Frame) {
    const { rig, input, engine } = this
    const { camera, car } = engine.ctx
    if (this.started) {
      if (!this.paused) rig.look(input.lookX, input.lookY, input.zoom, frame.time)
      rig.update(frame, car)
      this.#mirror.update(frame.dt, car)
      return
    }
    const { opening } = this
    opening.frame(camera.aspect)
    camera.position.copy(opening.eye)
    camera.fov = opening.fov
    camera.up.set(0, 1, 0)
    camera.lookAt(opening.look)
    camera.updateProjectionMatrix()
  }

  #tick(frame: Frame) {
    const { engine, input, physics, people, ui, regions } = this
    const { car } = engine.ctx
    input.update(frame.dt)
    this.#steer()
    if (!this.paused) {
      physics.focus.x = car.position.x
      physics.focus.y = car.position.y
      physics.focus.z = car.position.z
      physics.update(frame.dt)
      if (this.started) this.#rescue()
    }
    if (people) {
      people.update(frame)
      people.bodies().forEach((body, i) => physics.setWalker(i, body.x, body.y, body.z))
    }
    this.car.update(frame)
    this.#watch(frame)
    this.opening.update(frame)
    engine.focus.copy(car.position)
    this.#trunks?.update(car.position.x, car.position.z)
    this.plants?.update(frame)
    this.grass?.update(frame)
    for (const part of this.parts) part.update(frame)
    ui.carry(this.vehicle.ride?.tour === true)
    ui.update(frame, car)
    const { position, velocity } = car
    if (this.#full || (this.started && this.#unpaved < 2)) regions.update(frame.dt, position.x + velocity.x * LEAD, position.z + velocity.z * LEAD, this.#full ? undefined : SOON)
    if (this.started) this.pace.update(frame.dt)
  }

  async #skies(first: BiomeId) {
    for (const id of BIOMES) {
      if (id === first) continue
      await rest()
      await this.engine.sky.load(id)
    }
  }

  run() {
    const { renderer } = this.engine.ctx
    this.opening.light()
    if (this.engine.quality.mobile) lend(EAGER, 'hold')
    workDuring('hold')
    const timer = new THREE.Timer()
    timer.connect(document)
    renderer.setAnimationLoop(() => {
      timer.update()
      this.engine.step(tempo.step(Math.min(timer.getDelta(), 0.05)))
    })
    const fit = () => this.engine.resize()
    addEventListener('resize', fit)
    fit()
  }
}
