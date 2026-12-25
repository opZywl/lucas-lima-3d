import * as THREE from 'three/webgpu'
import { smoothstep, texture } from 'three/tsl'
import { GameAudio } from '../audio/audio'
import { Blast } from '../blast/blast'
import { CameraRig } from '../camera/rig'
import { CarVisual } from '../car/visual'
import { Content } from '../content/content'
import { Engine } from '../core/engine'
import type { Events } from '../core/events'
import { tempo } from '../core/tempo'
import { saveTier } from '../core/quality'
import { uTime } from '../core/uniforms'
import { Game } from '../game/game'
import { Happenings } from '../happenings/happenings'
import type { Input } from '../input/input'
import { People } from '../people/people'
import type { PeoplePlan, PoseId } from '../people/types'
import { Vehicle, type Spot } from '../physics/vehicle'
import { Physics } from '../physics/world'
import { Progress } from '../progress/progress'
import { BIOMES, type BiomeId, type Frame, type Portfolio, type Text, type Tier } from '../types'
import { leafTone } from '../core/palette'
import { PAINT } from '../terrain/maps'
import { mow } from '../terrain/mow'
import { turfTone } from '../terrain/terrain'
import { worldFromLayout, type Ui } from '../ui/ui'
import { Grass } from '../vegetation/grass'
import { loadPlacements, mergePlacements } from '../vegetation/placements'
import { Vegetation } from '../vegetation/vegetation'
import { riverCurrent } from '../water/flow'
import { Weather } from '../weather/weather'
import { Pace } from './pace'
import { Regions } from './regions'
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
const POSES: Record<string, PoseId> = { sit_ground: 'sitGround', laptop: 'sit', lean: 'idle', sweep: 'idle', fish: 'idle' }
const STRETCH = { near: 0.82, normal: 1, far: 1.32 }
const RESUME = 'lucas-lima-3d:resume'
const TOUR_FOV = 42
const TOUR_LIGHT = 0.62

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
  plants: Vegetation | null = null
  grass: Grass | null = null
  content: Content | null = null
  weather: Weather | null = null
  blast: Blast | null = null
  progress: Progress | null = null
  happenings: Happenings | null = null
  whole: Promise<void> = Promise.resolve()
  started = false
  paused = false
  #trunks: Trunks | null = null
  #portfolio: Portfolio
  #settled = false
  #busy = false
  #drowned = 0
  #tour = 0
  #veil = 0
  #view: CameraRig['view'] = 'chase'
  #tourEye = new THREE.Vector3()
  #tourLook = new THREE.Vector3()

  static async create(options: WorldOptions) {
    const { canvas, events, ui, input, webgl, tier, portfolio, progress } = options
    const at = options.at ?? World.#resume()
    const first = at?.biome ?? 'lucas'
    const start: Spot = at ?? HOME[first]
    progress(0.06, { en: 'raising the island', pt: 'erguendo a ilha' })
    const engine = await Engine.create({ canvas, events, start: [start.x, start.z], first, webgl, tier })
    const { ctx, ground } = engine
    const land = engine.warm(ctx.scene).then(() => engine.step(1 / 60))
    progress(0.4, { en: 'checking the tyres', pt: 'calibrando os pneus' })
    const [physics, car] = await Promise.all([Physics.create({ ground, events }), CarVisual.create(ctx)])
    const body = engine.enter(car.group)
    const { heights, samples, size } = ground
    physics.setTerrain({ heights, columns: samples, rows: samples, sizeX: size, sizeZ: size })
    const regions = await Regions.create(engine, physics)
    const world = new World(engine, physics, regions, ui, input, car, portfolio)
    const rules = engine.enter(world.game.group)
    progress(0.6, { en: 'lighting the plaza', pt: 'acendendo a praça' })
    const spawn = at ? start : world.spawn(first)
    engine.climate.settle(spawn.x, spawn.z)
    await Promise.all([regions.load(first), ...BIOMES.map((id) => (engine.climate.weights[id] > 0 ? engine.sky.load(id) : null))])
    progress(0.86, { en: 'warming up', pt: 'aquecendo' })
    world.vehicle.respawn(spawn)
    physics.update(1 / 60)
    world.rig.snap(ctx.car)
    engine.focus.copy(ctx.car.position)
    await Promise.all([land, body, rules])
    await engine.settle()
    ui.setWorld(worldFromLayout(engine.layout, world.game.landmarks))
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
    const wild = await loadPlacements(ctx)
    const placed = mergePlacements(wild as Record<string, Float32Array>, ...[...this.regions.data.values()].map((data) => data.plants))
    const plants = await Vegetation.create(ctx, placed, { snow: (x, z) => ground.snow(x, z), tone: (name, x, z, dice, warmth) => leafTone(engine.climate.lean(x, z, dice), name, (dice * 7.31) % 1, warmth) })
    await engine.enter(plants.group)
    this.plants = plants
    this.#trunks = new Trunks(this.physics, placed)
    mow(ground, maps, layout.size, [...this.regions.data.values()].flatMap((data) => data.mown ?? []))
    const layer = (index: number, channel: 'r' | 'g' | 'b') => (xz: any) => maps.paint(xz, index).level(0)[channel]
    this.grass = await Grass.create(ctx, {
      heightTexture: maps.height,
      worldSize: layout.size,
      nodes: { color: (xz) => turfTone(maps.climate(xz), (texture as any)(maps.noise, xz.div(31)).level(0).r, (texture as any)(maps.noise, xz.div(217)).level(0).r), height: maps.heightAt, normal: (xz) => maps.normalAt(xz), density: layer(PAINT.c, 'b'), snow: layer(PAINT.sky, 'b'), beach: layer(PAINT.b, 'g'), dry: (xz) => smoothstep(0.42, 0.78, (texture as any)(maps.noise, xz.div(217)).level(0).g).mul(0.4) },
      occupied: (x, z) => ground.grass(x, z) > 0.04
    })
  }

  async #populate() {
    const plan: PeoplePlan = { walks: [], spots: [] }
    for (const data of this.regions.data.values()) {
      plan.walks.push(...data.walks)
      plan.spots.push(...data.spots.map((spot) => ({ ...spot, pose: POSES[spot.pose] ?? (spot.pose as PoseId) })))
    }
    if (!plan.walks.length && !plan.spots.length) return
    const people = await People.create(this.engine.ctx, plan, (group) => this.engine.enter(group))
    this.physics.addWalkers(people.bodies().length)
    this.people = people
  }

  async #furnish() {
    const { engine, physics, regions, ui, game, parts } = this
    const { ctx } = engine
    const weather = await Weather.create(ctx, engine)
    this.weather = weather
    game.cheer = (at, kind) => weather.celebrate(at, kind)
    parts.push(weather)
    this.#adopt()
    await regions.invite((biome) => weather.add(biome))
    const content = await Content.create({ ctx, engine, physics, portfolio: this.#portfolio, lang: ui.locale.lang })
    this.content = content
    parts.push(content)
    this.#adopt()
    await regions.invite((biome) => content.add(biome))
  }

  async #join<T extends Part & { group: THREE.Object3D }>(part: Promise<T>) {
    const made = await part
    await this.engine.enter(made.group)
    this.parts.push(made)
    return made
  }

  async #play() {
    this.progress = await this.#join(Progress.create(this))
    this.blast = await this.#join(Blast.create(this))
    this.happenings = await this.#join(Happenings.create(this))
  }

  async #finish() {
    const steps = { weather: () => this.#furnish(), play: () => this.#play(), plants: () => this.#plant(), roads: () => this.regions.load('caminhos'), people: () => this.#populate() }
    for (const [name, step] of Object.entries(steps)) {
      try {
        await step()
      } catch (error) {
        console.warn(name, error)
      }
    }
    this.#settled = true
    void this.#skies()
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
      void this.#curtain(1, 0.9)
      rig.view = this.#view
      rig.snap(engine.ctx.car)
      rig.glide(2.6, this.#tourEye, this.#tourLook, TOUR_FOV)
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
    const patience = new Promise((done) => setTimeout(done, 12000))
    await Promise.race([Promise.all([regions.load(biome), engine.sky.load(biome)]), patience])
    const spot = this.spawn(biome)
    vehicle.respawn(spot)
    this.physics.update(1 / 60)
    engine.climate.settle(spot.x, spot.z)
    rig.snap(engine.ctx.car)
    await new Promise((done) => setTimeout(done, 120))
    await this.#curtain(1, 0.6)
    this.#busy = false
  }

  #steer() {
    const { input, vehicle, started, paused } = this
    const free = started && !paused && !this.#busy && input.mode === 'drive'
    if (free) vehicle.setInput(input)
    else vehicle.setInput({ throttle: 0, brake: 0, steer: 0, handbrake: 1, boost: false })
  }

  #rescue(dt: number) {
    const { car } = this.engine.ctx
    const { position } = car
    this.#drowned = car.submerged > 0.55 ? this.#drowned + dt : 0
    if (this.#drowned > 5 || position.y < -18) {
      this.#drowned = 0
      this.engine.ctx.events.emit('respawn')
    }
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
    const { position, forward } = car
    const wide = camera.aspect > 1.1
    const angle = Math.atan2(-forward.x, -forward.z) + 0.52 + Math.sin(this.#tour * 0.16) * 0.34
    const away = (wide ? 9.2 : 12.5) - Math.sin(this.#tour * 0.11) * 0.9
    camera.position.set(position.x + Math.sin(angle) * away, position.y + 1.5 + Math.sin(this.#tour * 0.13) * 0.45, position.z + Math.cos(angle) * away)
    const floor = engine.ground.height(camera.position.x, camera.position.z) + 0.6
    if (camera.position.y < floor) camera.position.y = floor
    camera.fov = TOUR_FOV
    camera.up.set(0, 1, 0)
    this.#tourEye.copy(camera.position)
    const aside = wide ? 3.1 : 0
    this.#tourLook.set(position.x - Math.cos(angle) * aside, position.y + (wide ? 1.9 : 3.4), position.z + Math.sin(angle) * aside)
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
      if (this.started) this.#rescue(frame.dt)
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
    if (this.started && this.#settled) {
      regions.update(frame.dt, car.position.x, car.position.z)
      this.pace.update(frame.dt)
    }
  }

  async #skies() {
    const { sky, layout, ctx } = this.engine
    const away = (id: BiomeId) => Math.hypot(layout.biomes[id].center[0] - ctx.car.position.x, layout.biomes[id].center[2] - ctx.car.position.z)
    for (const id of [...BIOMES].sort((a, b) => away(a) - away(b))) {
      await sky.load(id)
      await new Promise((done) => setTimeout(done, 400))
    }
  }

  run() {
    const { renderer } = this.engine.ctx
    this.engine.pipeline.fade.value = 0
    void this.#curtain(TOUR_LIGHT, 1.6)
    const timer = new THREE.Timer()
    timer.connect(document)
    renderer.setAnimationLoop(() => {
      timer.update()
      this.engine.step(tempo.step(Math.min(timer.getDelta(), 0.05)))
    })
    addEventListener('resize', () => this.engine.resize())
    this.whole = this.#finish()
  }
}
