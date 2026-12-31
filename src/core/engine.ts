import * as THREE from 'three/webgpu'
import { Batch } from '../biomes/batch'
import { Biome } from '../biomes/biome'
import { rehearsal } from '../biomes/rehearsal'
import { Clouds } from '../sky/clouds'
import { LampLight } from '../sky/lamps'
import { RingShadows } from '../sky/shadows'
import { Sky } from '../sky/sky'
import { Ground } from '../terrain/ground'
import { WorldMaps } from '../terrain/maps'
import { Skyline } from '../terrain/skyline'
import { Terrain } from '../terrain/terrain'
import { Water } from '../water/water'
import type { BiomeId, CarState, Frame, Quality, Tier } from '../types'
import { Assets, PATCHES, solid } from './assets'
import { Climate } from './climate'
import type { Ctx } from './context'
import { Events } from './events'
import type { Layout } from './layout'
import { Materials } from './materials'
import { installPaint } from './paint'
import { Pipeline } from './pipeline'
import { guessTier, makeQuality, savedTier } from './quality'
import { watch } from './rescue'
import { drew, rest } from './rest'
import { spend } from './spend'
import { loadStrokes } from './strokes'
import { Swift } from './swift'
import { uCar, uCarVelocity, uDelta, uEye, uFocus, uTime } from './uniforms'
import layoutData from '@shared/layout.json'

const HAZE = { low: 110, medium: 170, high: 240, ultra: 420 }
const RINGS: Record<Tier, { reach: number[]; every: number[] }> = {
  low: { reach: [46], every: [1] },
  medium: { reach: [28, 130], every: [1, 3] },
  high: { reach: [26, 150], every: [1, 3] },
  ultra: { reach: [22, 80, 260], every: [1, 2, 5] }
}

export const freshCar = (): CarState => ({
  position: new THREE.Vector3(),
  quaternion: new THREE.Quaternion(),
  velocity: new THREE.Vector3(),
  forward: new THREE.Vector3(0, 0, -1),
  speed: 0,
  steer: 0,
  throttle: 0,
  brake: 0,
  reverse: false,
  rpm: 0.1,
  gear: 1,
  load: 0,
  airborne: false,
  boost: false,
  submerged: 0,
  lights: false,
  wheels: Array.from({ length: 4 }, () => ({ center: new THREE.Vector3(), contactPoint: new THREE.Vector3(), steer: 0, spin: 0, compression: 0, contact: true, surface: 'asphalt' as const, slip: 0 }))
})

type Task = (frame: Frame) => void

export interface EngineOptions {
  canvas: HTMLCanvasElement
  start: [number, number]
  first: BiomeId
  webgl?: boolean
  tier?: Tier
  events?: Events
  quality?: Partial<Quality>
}

export class Engine {
  readonly ctx: Ctx
  readonly layout: Layout
  readonly ground: Ground
  readonly maps: WorldMaps
  readonly sky: Sky
  readonly terrain: Terrain
  readonly water: Water
  readonly clouds: Clouds
  readonly materials: Materials
  readonly climate: Climate
  readonly sun: THREE.DirectionalLight
  readonly shadows: RingShadows
  readonly skyline: Skyline
  readonly biomes = new Map<string, Biome>()
  readonly focus = uFocus.value
  pipeline: Pipeline
  #tasks: Task[] = []
  readonly #hurt = new Set<Task>()
  readonly #rehearsed: THREE.Object3D[] = []
  blind = false
  #frame: Frame = { dt: 0, time: 0 }
  #ratio = 1
  #average = 1 / 60
  #work = 0.004

  static async create(options: EngineOptions) {
    const layout = layoutData as unknown as Layout
    installPaint()
    const renderer = new THREE.WebGPURenderer({ canvas: options.canvas, antialias: false, forceWebGL: options.webgl, powerPreference: 'high-performance' } as any)
    await renderer.init()
    watch(renderer)
    await Swift.create(renderer)
    const webgpu = (renderer.backend as any).isWebGPUBackend === true
    const quality = { ...makeQuality(options.tier ?? savedTier() ?? guessTier(webgpu), webgpu), ...options.quality }
    renderer.setPixelRatio(quality.pixelRatio)
    renderer.setSize(innerWidth, innerHeight)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    const scene = new THREE.Scene()
    scene.matrixWorldAutoUpdate = false
    Batch.joined = webgpu
    Batch.thrift = quality.tier === 'low' ? 0.6 : 1
    Batch.haze = HAZE[quality.tier]
    scene.onBeforeRender = (_renderer, _scene, lens) => {
      Batch.camera = lens
    }
    const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.2, 5200)
    const events = options.events ?? new Events()
    const assets = new Assets()
    const [ground, climate, sky] = await Promise.all([Ground.create(layout), Climate.create(layout.size, events), Sky.create(renderer, quality, layout, options.first)])
    climate.settle(...options.start)
    const [noise, strokes] = await Promise.all([assets.planes(...PATCHES).catch(() => solid(128, 128, 128, 128)), loadStrokes(quality.mobile ? 2 : 6)])
    const maps = await WorldMaps.create(ground, layout, noise)
    const ctx: Ctx = { renderer, scene, camera, assets, quality, events, ground, car: freshCar(), climate }
    const [terrain, water, clouds] = await Promise.all([new Terrain(ctx, maps, noise, strokes), Water.create(ctx, layout, maps, sky), Clouds.create(ctx, layout, sky)])
    const materials = new Materials(ctx, maps, noise, strokes)
    spend(noise as THREE.DataTexture)
    return new Engine(ctx, layout, ground, maps, sky, terrain, water, clouds, materials, climate)
  }

  private constructor(ctx: Ctx, layout: Layout, ground: Ground, maps: WorldMaps, sky: Sky, terrain: Terrain, water: Water, clouds: Clouds, materials: Materials, climate: Climate) {
    this.ctx = ctx
    this.layout = layout
    this.ground = ground
    this.maps = maps
    this.sky = sky
    this.terrain = terrain
    this.water = water
    this.clouds = clouds
    this.materials = materials
    materials.coat = (name, shade) => terrain.coat(name, shade)
    water.warm = (object, stage) => this.pipeline.compileFor(object, stage)
    this.climate = climate
    const { scene, quality } = ctx
    this.skyline = Batch.skyline = new Skyline(ground, layout.river, terrain.cells)
    this.sun = new THREE.DirectionalLight(0xffffff, 1)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize)
    this.shadows = new RingShadows(this.sun, RINGS[quality.tier], (maps.sunlight as any)())
    ;(this.sun.shadow as any).shadowNode = this.shadows
    scene.add(this.sun, this.sun.target, new LampLight(maps), sky.dome, terrain.group, water.group, clouds.mesh)
    ;(scene as any).environmentNode = sky.environment
    this.pipeline = new Pipeline(ctx.renderer, scene, ctx.camera, quality, sky, maps, this.shadows)
    this.pipeline.before = (renderer, camera) => water.reflect(renderer, camera)
    if (import.meta.env.DEV) Object.assign(globalThis, { __engine: this })
  }

  get quality(): Quality {
    return this.ctx.quality
  }

  onFrame(task: Task) {
    this.#tasks.push(task)
  }

  async addBiome(id: string, rank?: number, seen: (left: number) => void = () => {}) {
    const { ctx, biomes, materials, maps } = this
    const biome = biomes.get(id) ?? (await Biome.create(ctx, id))
    biomes.set(id, biome)
    ctx.scene.add(biome.group)
    while (biome.files.length) {
      const piece = await biome.grow(ctx, materials, maps, rest)
      await this.warm(piece, rank)
      biome.group.add(piece)
      seen(biome.files.length)
    }
    return biome
  }

  warm(object: THREE.Object3D, rank?: number) {
    return this.pipeline.compile(object, rank)
  }

  async rehearse(cast: THREE.Object3D | Promise<THREE.Object3D> = rehearsal(this.materials)) {
    const group = await cast
    this.#rehearsed.push(group)
    await this.warm(group)
  }

  async enter(object: THREE.Object3D, rank?: number) {
    await this.warm(object, rank)
    this.ctx.scene.add(object)
  }

  async settle() {
    for (let i = 0; i < 4; i++) {
      this.step(1 / 60)
      await this.pipeline.settled()
    }
  }

  snapshot(): Promise<Blob | null> {
    this.pipeline.render()
    const canvas = this.ctx.renderer.domElement as HTMLCanvasElement
    return new Promise((done) => canvas.toBlob(done, 'image/png'))
  }

  resize() {
    const { camera, renderer } = this.ctx
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(innerWidth, innerHeight)
  }

  set ratio(value: number) {
    if (value === this.#ratio) return
    this.#ratio = value
    this.pipeline.scale = value
  }

  get ratio() {
    return this.#ratio
  }

  get average() {
    return this.#average
  }

  get work() {
    return this.#work
  }

  step(dt: number) {
    const began = performance.now()
    this.#advance(dt)
    const spent = performance.now() - began
    this.#work += (spent / 1000 - this.#work) * 0.04
    drew(spent)
  }

  #attempt(task: Task, frame: Frame) {
    try {
      task(frame)
    } catch (error) {
      if (!this.#hurt.has(task)) console.error(error)
      this.#hurt.add(task)
    }
  }

  #advance(dt: number) {
    const { ctx, sun, sky, focus } = this
    const frame = this.#frame
    frame.dt = dt
    frame.time += dt
    this.#average += (dt - this.#average) * 0.04
    uTime.value = frame.time
    uDelta.value = dt
    for (const task of this.#tasks) this.#attempt(task, frame)
    const eye = ctx.camera.position
    this.climate.update(frame, focus.x, focus.z)
    sky.update(this.climate, eye)
    uCar.value.copy(ctx.car.position)
    uCarVelocity.value.copy(ctx.car.velocity)
    sun.color.copy(sky.sunColor)
    sun.intensity = 1
    sun.target.position.copy(focus)
    sun.position.copy(focus).addScaledVector(sky.sunDirection, 120)
    this.shadows.focus.copy(focus)
    this.terrain.update(eye.x, eye.z)
    this.water.update(eye, ctx.car, frame.time, frame.dt)
    this.clouds.update(eye, frame.time)
    Batch.eye.copy(eye)
    uEye.value.copy(eye)
    this.skyline.update(eye, dt)
    if (this.blind) return
    ctx.scene.updateMatrixWorld()
    this.pipeline.sync()
    this.pipeline.hazeFloor = Math.max(0, this.ground.height(eye.x, eye.z) - 6)
    this.pipeline.render()
  }
}
