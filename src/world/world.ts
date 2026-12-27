import * as THREE from 'three/webgpu'
import { smoothstep, texture } from 'three/tsl'
import { GameAudio } from '../audio/audio'
import { Blast } from '../blast/blast'
import { ARRIVAL } from '../blast/regrow'
import { CameraRig } from '../camera/rig'
import { CarVisual } from '../car/visual'
import { Content } from '../content/content'
import { Engine } from '../core/engine'
import type { Events } from '../core/events'
import { tempo } from '../core/tempo'
import { hush, rest, workDuring } from '../core/rest'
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
import { Physics } from '../physics/world'
import type { Progress } from '../progress/progress'
import { CLEARINGS, LAWNS } from '../shores/rules/lawns'
import type { Shores } from '../shores/shores'
import { BIOMES, type BiomeId, type Frame, type Portfolio, type Text, type Tier } from '../types'
import { leafTone } from '../core/palette'
import { PAINT } from '../terrain/maps'
import { mow } from '../terrain/mow'
import { turfTone } from '../terrain/terrain'
import { worldFromLayout, type Ui } from '../ui/ui'
import { Grass } from '../vegetation/grass'
import { loadPlacements, mergePlacements } from '../vegetation/placements'
import { SPECIES } from '../vegetation/species'
import { Vegetation } from '../vegetation/vegetation'
import { clearVerge } from '../vegetation/verge'
import { riverCurrent } from '../water/flow'
import type { Weather } from '../weather/weather'
import type { Wings } from '../wings/wings'
import { Pace } from './pace'
import { Regions } from './regions'
import { titleShot } from './title'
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

const HOME: Record<BiomeId, Spot> = {
  lucas: { x: 0, z: 62, yaw: 0 },
  natal: { x: 0, z: -282, yaw: 0 },
  praia: { x: 20, z: 276, yaw: Math.PI },
  serra: { x: -282, z: 8, yaw: Math.PI / 2 }
}
const POSES: Record<string, PoseId> = { sit_ground: 'sitGround', laptop: 'sit', lean: 'idle', sweep: 'idle' }
const STRETCH = { near: 0.82, normal: 1, far: 1.32 }
const RESUME = 'lucas-lima-3d:resume'
const PATIENCE = 1200
const START: Spot = { x: 3.4, z: 48.2, yaw: 0.24 }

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
  readonly audio: GameAudio
  people: People | null = null
  life: Life | null = null
  plants: Vegetation | null = null
  grass: Grass | null = null
  content: Content | null = null
  weather: Weather | null = null
  wings: Wings | null = null
  shores: Shores | null = null
  blast: Blast | null = null
  progress: Progress | null = null
  happenings: Happenings | null = null
  started = false
  paused = false
  whole: Promise<void> = Promise.resolve()
  #trunks: Trunks | null = null
  #portfolio: Portfolio
  #busy = false
  #tour = 0
  #staged = false
  #tourFov = 42
  #first: BiomeId = 'lucas'
  #tell: (share: number, label: Text) => void = () => {}
  #news: [number, Text] = [0, { en: '', pt: '' }]
  #full = false
  #veil = 0
  #view: CameraRig['view'] = 'chase'
  #tourEye = new THREE.Vector3()
  #tourLook = new THREE.Vector3()

  static async create(options: WorldOptions) {
    const { canvas, events, ui, input, webgl, tier, portfolio, progress } = options
    const at = options.at ?? World.#resume()
    const first = at?.biome ?? 'lucas'
    const start: Spot = at ?? HOME[first]
    workDuring('loading')
    progress(0.05, { en: 'raising the island', pt: 'erguendo a ilha' })
    const engine = await Engine.create({ canvas, events, start: [start.x, start.z], first, webgl, tier })
    const { ctx, ground } = engine
    progress(0.24, { en: 'checking the tyres', pt: 'calibrando os pneus' })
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
    world.#tell = (share, label) => progress(0.4 + share * 0.56, label)
    progress(0.36, { en: 'building the plaza', pt: 'montando a praça' })
    world.vehicle.respawn(spawn)
    physics.update(1 / 60)
    world.rig.snap(ctx.car)
    engine.focus.copy(ctx.car.position)
    await Promise.all([land.then(() => engine.settle()), regions.load(first, 0), world.#stage()])
    progress(0.97, { en: 'opening the gates', pt: 'abrindo os portões' })
    if (world.#staged && !ui.settings.reduced) world.blast?.letters?.wait()
    ui.setWorld(worldFromLayout(engine.layout, world.game.landmarks))
    world.#tell = () => {}
    world.whole = world.#finish()
    await Promise.race([world.whole, new Promise((done) => setTimeout(done, PATIENCE))])
    await engine.settle()
    world.#tell = progress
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
    this.rig.obstacle = (from, to) => physics.clearance(from, to, 'camera')
    this.rig.cabin = car.body.matrix
    this.pace = new Pace(engine)
    physics.setWaves((x, z) => water.height(x, z, uTime.value) - ground.water(x, z), riverCurrent(layout))
    this.game = new Game({ ctx, ui, input, physics, portfolio, points: (name) => regions.points(name) })
    this.audio = new GameAudio({ events: ctx.events, camera: ctx.camera, hollows: layout.tunnels })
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
    const open = runways(ramps, [...packs.flatMap((data) => data.clear ?? []), ...CLEARINGS])
    const wild = await loadPlacements(ctx, undefined, (name, x, z) => SPECIES[name].kind === 'plant' || !open(x, z, 0.5))
    const placed = mergePlacements(wild as Record<string, Float32Array>, ...packs.map((data) => data.plants))
    clearVerge(placed, SPECIES, layout, (x, z) => ground.height(x, z))
    clearLanes(placed, SPECIES, runways(ramps))
    const plants = await Vegetation.create(ctx, placed, { snow: (x, z) => ground.snow(x, z), tone: (name, x, z, dice, warmth) => leafTone(engine.climate.lean(x, z, dice), name, (dice * 7.31) % 1, warmth) })
    await engine.enter(plants.group, 0)
    this.plants = plants
    this.#trunks = new Trunks(this.physics, placed)
    mow(ground, maps, layout.size, [...packs.flatMap((data) => data.mown ?? []), ...LAWNS])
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
    const { Life } = await import('../life/life')
    const life = await Life.create({ ctx: engine.ctx, engine })
    life.company = () => this.people?.bodies() ?? []
    this.life = life
    parts.push(life)
    await regions.invite((biome) => life.add(biome))
  }

  async #soar() {
    const { engine, regions, parts } = this
    const { Wings } = await import('../wings/wings')
    const wings = await Wings.create({ ctx: engine.ctx, engine, water: () => this.weather })
    this.wings = wings
    parts.push(wings)
    await regions.invite((biome) => wings.add(biome))
  }

  async #furnish() {
    const { engine, physics, regions, ui } = this
    const { ctx } = engine
    const content = await Content.create({ ctx, engine, physics, portfolio: this.#portfolio, lang: ui.locale.lang })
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
    const { Weather } = await import('../weather/weather')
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
    const { Shores } = await import('../shores/shores')
    this.shores = await this.#join(Shores.create(this))
  }

  async #play() {
    const [{ Progress }, { Happenings }] = await Promise.all([import('../progress/progress'), import('../happenings/happenings')])
    this.progress = await this.#join(Progress.create(this))
    this.happenings = await this.#join(Happenings.create(this))
  }

  #stage() {
    return this.#share([
      { label: { en: 'hanging the signs', pt: 'pendurando as placas' }, weight: 4, run: () => this.#furnish() },
      { label: { en: 'planting the trees', pt: 'plantando as árvores' }, weight: 4, run: () => this.#plant() },
      { label: { en: 'hiding the bombs', pt: 'escondendo as bombas' }, weight: 2, run: () => this.#blow() }
    ])
  }

  async #finish() {
    const { engine, regions, game, audio } = this
    await this.#share([
      { label: { en: 'calling everyone', pt: 'chamando a turma' }, weight: 3, run: () => this.#populate() },
      { label: { en: 'opening the gates', pt: 'abrindo os portões' }, weight: 2, run: () => engine.enter(game.group) },
      { label: { en: 'calling the wind', pt: 'chamando o vento' }, weight: 3, run: () => this.#breathe() },
      { label: { en: 'opening the roads', pt: 'abrindo as estradas' }, weight: 2, run: () => regions.load('caminhos') },
      { label: { en: 'waking the animals', pt: 'acordando os bichos' }, weight: 2, run: () => this.#wake() },
      { label: { en: 'calling the dragon', pt: 'chamando o dragão' }, weight: 2, run: () => this.#soar() },
      { label: { en: 'inflating the balloons', pt: 'enchendo os balões' }, weight: 2, run: () => this.#moor() },
      { label: { en: 'hiding the prizes', pt: 'escondendo os prêmios' }, weight: 2, run: () => this.#play() },
      { label: { en: 'mixing the paints', pt: 'misturando as tintas' }, weight: 2, run: () => Promise.all([engine.rehearse(), engine.rehearse(this.content?.rehearse())]) },
      { label: { en: 'painting the sky', pt: 'pintando o céu' }, weight: 2, run: () => this.#skies(this.#first) },
      { label: { en: 'tuning the engine', pt: 'afinando o motor' }, weight: 1, run: async () => (await rest(), audio.prepare()) }
    ])
    this.#full = true
  }

  async #share(jobs: { label: Text; weight: number; run: () => Promise<unknown> }[]) {
    const total = jobs.reduce((sum, { weight }) => sum + weight, 0)
    const open = new Set(jobs)
    let done = 0
    const say = (share: number, { label }: { label: Text }) => {
      this.#news = [share, label]
      this.#tell(share, label)
    }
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
    rig.still = settings.reduced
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
  }

  #listen(events: Events) {
    const { ui, input, rig, vehicle, engine } = this
    events.on('start', () => {
      this.started = true
      workDuring('driving')
      void this.#curtain(1, 0.9)
      rig.view = this.#view
      rig.snap(engine.ctx.car)
      rig.glide(2.6, this.#tourEye, this.#tourLook, this.#tourFov)
    })
    events.on('pause', ({ open }) => (this.paused = open))
    events.on('travel', ({ biome }) => void this.travel(biome))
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
    this.#adopt()
    ui.settings.on((values, key) => {
      this.#adopt()
      if (key === 'quality') this.#restart(values.quality === 'auto' ? null : values.quality)
    })
  }

  #restart(tier: Tier | null) {
    saveTier(tier)
    const { position, forward } = this.engine.ctx.car
    sessionStorage.setItem(RESUME, JSON.stringify({ x: position.x, y: position.y + 0.4, z: position.z, yaw: Math.atan2(-forward.x, -forward.z), biome: this.engine.climate.biome }))
    setTimeout(() => location.reload(), 400)
  }

  async #curtain(light: number, seconds = 0.35) {
    const { fade } = this.engine.pipeline
    const from = fade.value
    const start = performance.now()
    const ticket = ++this.#veil
    await new Promise<void>((done) => {
      const run = () => {
        if (ticket !== this.#veil) return done()
        const k = Math.min(1, (performance.now() - start) / (seconds * 1000))
        fade.value = from + (light - from) * k
        if (k < 1) requestAnimationFrame(run)
        else done()
      }
      run()
    })
  }

  async travel(biome: BiomeId) {
    if (this.#busy) return
    this.#busy = true
    const { engine, regions, vehicle, rig } = this
    await this.#curtain(0)
    engine.blind = true
    workDuring('loading')
    const patience = new Promise((done) => setTimeout(done, 12000))
    await Promise.race([Promise.all([regions.load(biome), engine.sky.load(biome)]), patience])
    const spot = this.spawn(biome)
    vehicle.respawn(spot)
    this.physics.update(1 / 60)
    engine.climate.settle(spot.x, spot.z)
    rig.snap(engine.ctx.car)
    engine.blind = false
    await new Promise((done) => setTimeout(done, 160))
    workDuring('driving')
    await this.#curtain(1, 0.6)
    this.#busy = false
  }

  #steer() {
    const { input, vehicle, started, paused } = this
    const free = started && !paused && !this.#busy && input.mode === 'drive'
    if (free) vehicle.setInput(input)
    else vehicle.setInput({ throttle: 0, brake: 0, steer: 0, handbrake: 1, boost: false })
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
      return
    }
    this.#tour += frame.dt
    const wide = camera.aspect > 1.1
    if (this.#staged) {
      const { eye, look, fov } = titleShot(camera.aspect)
      const sway = Math.sin(this.#tour * 0.21) * 0.5
      camera.position.set(eye[0] + sway, eye[1] + Math.sin(this.#tour * 0.17) * 0.16, eye[2])
      this.#tourLook.set(look[0] + sway * 0.3, look[1], look[2])
      this.#tourFov = fov
    } else {
      const { position, forward } = car
      const angle = Math.atan2(-forward.x, -forward.z) + 0.52 + Math.sin(this.#tour * 0.16) * 0.34
      const away = (wide ? 9.2 : 12.5) - Math.sin(this.#tour * 0.11) * 0.9
      camera.position.set(position.x + Math.sin(angle) * away, position.y + 1.5 + Math.sin(this.#tour * 0.13) * 0.45, position.z + Math.cos(angle) * away)
      const aside = wide ? 3.1 : 0
      this.#tourLook.set(position.x - Math.cos(angle) * aside, position.y + (wide ? 1.9 : 3.4), position.z + Math.sin(angle) * aside)
      this.#tourFov = 42
    }
    const floor = engine.ground.height(camera.position.x, camera.position.z) + 0.6
    if (camera.position.y < floor) camera.position.y = floor
    camera.fov = this.#tourFov
    camera.up.set(0, 1, 0)
    this.#tourEye.copy(camera.position)
    camera.lookAt(this.#tourLook)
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
    engine.focus.copy(car.position)
    this.#trunks?.update(car.position.x, car.position.z)
    this.plants?.update(frame)
    this.grass?.update(frame)
    for (const part of this.parts) part.update(frame)
    ui.update(frame, car)
    if (this.#full) regions.update(frame.dt, car.position.x, car.position.z)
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
    this.engine.pipeline.fade.value = 0
    void this.#curtain(1, 0.9)
    const falling = this.#staged && !this.ui.settings.reduced
    if (falling) {
      setTimeout(() => this.blast?.letters?.arrive(), 450)
      setTimeout(() => this.people?.applaud(-0.5, 36.6), 450 + ARRIVAL * 1000)
    }
    const timer = new THREE.Timer()
    timer.connect(document)
    renderer.setAnimationLoop(() => {
      timer.update()
      this.engine.step(tempo.step(Math.min(timer.getDelta(), 0.05)))
    })
    addEventListener('resize', () => this.engine.resize())
    this.ui.onHold = () => {
      workDuring('hold')
      this.#tell(...this.#news)
    }
    workDuring('title')
    hush(falling ? 0.5 + ARRIVAL : 0.9)
  }
}
