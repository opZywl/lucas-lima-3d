import * as THREE from 'three/webgpu'
import { uniform } from 'three/tsl'
import type { Ctx } from '../core/context'
import { BASE, RADIUS, TRACK } from '../physics/car'
import { SHADE_ONLY } from '../sky/shadows'
import { BIOMES, type BiomeId, type Frame, type GameEvents, type Quality } from '../types'
import { Beat } from './beat'
import { LAMPS } from './bones'
import { Chassis } from './chassis'
import { Coat } from './coat'
import { Dents } from './dents'
import { DirtMeter } from './dirt'
import { Driver } from './driver'
import { fitTo } from './fit'
import { Floats } from './floats'
import { Floor } from './floor'
import { makeCones, makeHalos } from './glow'
import { Lamps, type Side } from './lamps'
import { Load } from './load'
import { laden, readModel, stock, type Level, type Model } from './model'
import { FACTORY } from './palette'
import { makePieces, posePiece, type Piece } from './pieces'
import { Rig } from './rig'
import { Running } from './running'
import { Spring, clamp, ease, smooth } from './springs'
import { Stow } from './stow'
import { Sway } from './sway'
import { Wipers } from './wipers'

const HAT = new THREE.Vector3(0, 2.13, 0.36)
const TIP = new THREE.Vector3(0.605, 0.385, 2.03)
const SEEN = 1
const SHADE = 1 << SHADE_ONLY
const FAR = { low: 22, medium: 32, high: 42, ultra: 58 }
const WIDE = 2.1445
const FLOOR: Record<BiomeId, number> = { lucas: 0.5, natal: 0.75, praia: 0.6, serra: 0.5, mistico: 0.6 }

interface Look {
  body: THREE.SkinnedMesh
  glass: THREE.SkinnedMesh
}

export class CarVisual {
  readonly group = new THREE.Group()
  readonly body = new THREE.Group()
  readonly roof = new THREE.Group()
  readonly exhaust = { position: new THREE.Vector3(), direction: new THREE.Vector3(0, 0, 1) }
  readonly dirt = new DirtMeter()
  readonly signals: Lamps
  readonly rig = new Rig()
  #ctx: Ctx
  #model: Model
  #coat: Coat
  #near: Look
  #far: Look
  #halos: THREE.Mesh
  #cones: THREE.Mesh
  #floor: Floor
  #dents: Dents
  #beat: Beat
  #load: Load
  #floats: Floats
  #chassis = new Chassis()
  #running = new Running()
  #sway = new Sway()
  #driver = new Driver()
  #stow = new Stow()
  #wipers = new Wipers()
  #bare = new Spring(3, 0.4)
  #night = uniform(0)
  #haze = uniform(new THREE.Vector2())
  #ground = uniform(0)
  #reach: number
  #behind = 1
  #gone = false
  #warm = 4
  #ear = 1
  #soot = 0
  #wet = false
  #packed: BiomeId | null = null
  #pieces: Piece[] | null = null
  #offs: (() => void)[] = []
  #at = new THREE.Vector3()
  #right = new THREE.Vector3()
  #eye = new THREE.Vector3()
  #turn = new THREE.Quaternion()
  #contacts: THREE.Vector3[]

  static async create(ctx: Ctx): Promise<CarVisual> {
    const [{ scene }, floats] = await Promise.all([ctx.assets.gltf('car/toy.glb'), Floats.create(ctx.assets)])
    return new CarVisual(ctx, scene, floats)
  }

  private constructor(ctx: Ctx, scene: THREE.Object3D, floats: Floats) {
    this.#ctx = ctx
    this.#floats = floats
    const { quality, events, climate, car } = ctx
    const simple = quality.tier === 'low'
    this.group.name = 'car'
    this.body.name = 'car_body'
    this.roof.name = 'car_roof'
    this.body.matrixAutoUpdate = this.roof.matrixAutoUpdate = false
    this.group.add(this.body, this.roof)
    this.#model = readModel(scene)
    this.#coat = new Coat(this.#model.inks, simple)
    this.#near = this.#dress(this.#model.near, 'near')
    this.#far = this.#dress(this.#model.far, 'far')
    this.#dents = new Dents(this.#model.near.body)
    this.#beat = new Beat(car, fitTo({ radius: RADIUS, base: BASE, track: TRACK }))
    this.#load = new Load(climate.biome)
    this.#contacts = car.wheels.map((wheel) => wheel.contactPoint)
    this.#reach = FAR[quality.tier]
    this.signals = new Lamps()
    this.#halos = makeHalos(this.#coat.levels, this.#night)
    this.#cones = makeCones(this.#haze)
    this.#floor = new Floor(this.#coat.levels)
    this.body.add(this.signals.group, this.#halos, this.#cones, this.#seat(), floats.mesh)
    this.group.add(this.#floor.mesh)
    this.still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    this.#listen(events)
  }

  #listen(events: Ctx['events']) {
    const glad = () => this.#driver.cheer()
    this.#offs.push(
      events.on('biome', ({ id }) => this.load(id)),
      events.on('quality', ({ quality }) => this.#suit(quality)),
      events.on('respawn', () => this.#fresh(true)),
      events.on('repaired', () => this.#fresh(false)),
      events.on('crash', (hit) => this.#crash(hit)),
      events.on('horn', () => this.#honk()),
      events.on('boom', ({ position, radius }) => this.#startle(position, radius)),
      events.on('unlock', glad),
      events.on('goal', glad),
      events.on('strike', glad),
      events.on('happening', ({ state }) => state === 'won' && glad())
    )
  }

  get cargo(): BiomeId {
    return this.#load.wanted
  }

  get still() {
    return this.#load.still
  }

  set still(on: boolean) {
    this.#load.still = on
    this.#beat.calm = on ? 0.22 : 1
  }

  load(id: BiomeId) {
    this.#load.wanted = id
  }

  laden(id: BiomeId) {
    return laden(this.#model.far, id)
  }

  paint(main: string = FACTORY.main, trim: string = FACTORY.trim, pattern?: string) {
    this.#coat.paint(main, trim, pattern)
    this.#floats.dress(main, trim)
  }

  blink(side: Side | null) {
    this.signals.blink(side)
  }

  hazard(seconds = 4) {
    this.signals.hazard(seconds)
  }

  interior(on: boolean) {
    this.signals.courtesy = on ? 1 : 0
  }

  wipe(times = 2) {
    this.#wipers.sweep(times)
  }

  wash() {
    this.dirt.set({ mud: 0, sand: 0, snow: 0, damp: 1 })
  }

  pieces() {
    this.#pieces ??= makePieces(this.#model, this.#coat.material)
    this.group.updateMatrixWorld()
    for (const piece of this.#pieces) posePiece(piece, this.rig, this.group.matrixWorld)
    return this.#pieces
  }

  #dress(level: Level, name: string): Look {
    const make = (geometry: THREE.BufferGeometry, material: THREE.Material, label: string) => {
      const mesh = new THREE.SkinnedMesh(geometry, material)
      mesh.name = `car_${label}_${name}`
      mesh.bindMode = THREE.DetachedBindMode
      mesh.bind(this.rig, new THREE.Matrix4())
      mesh.boundingSphere = geometry.boundingSphere!.clone()
      mesh.castShadow = name === 'far' && label === 'body'
      mesh.receiveShadow = true
      this.group.add(mesh)
      return mesh
    }
    const glass = make(level.glass, this.#coat.glass, 'glass')
    glass.renderOrder = 3
    return { body: make(level.body, this.#coat.material, 'body'), glass }
  }

  #seat() {
    const { x, y, z } = HAT
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([x - 0.1, y, z, x + 0.1, y, z, x, y, z + 0.1]), 3))
    const seat = new THREE.Mesh(geometry, new THREE.MeshBasicNodeMaterial({ visible: false }))
    seat.name = 'car_seat'
    seat.visible = false
    return seat
  }

  #suit(quality: Quality) {
    this.#reach = FAR[quality.tier]
  }

  #fresh(hazard: boolean) {
    if (hazard) this.hazard(4.2)
    this.#beat.reset()
    for (const part of [this.#chassis, this.#running, this.#sway, this.#driver, this.#stow, this.#floor]) part.reset()
    this.#dents.heal()
    this.#soot = 0
    this.#chassis.knock(1.6)
    this.#sway.knock(2.4)
  }

  #crash({ force, position }: GameEvents['crash']) {
    if (force > 0.18) this.#dents.hit(this.group.worldToLocal(this.#at.copy(position)), force)
    this.#chassis.knock(force * 0.9, (this.#at.x > 0 ? 1 : -1) * force * 0.8)
    this.#sway.knock(force * 4)
  }

  #honk() {
    this.#driver.heed((this.#ear = -this.#ear) * 0.55, 0.5)
    this.#chassis.knock(0.35)
  }

  #startle(position: THREE.Vector3, radius: number) {
    const { car } = this.#ctx
    const away = this.#at.copy(position).sub(car.position)
    const far = away.length()
    if (far > radius + 42) return
    away.applyQuaternion(this.#turn.copy(car.quaternion).invert())
    this.#driver.heed(Math.atan2(-away.x, -away.z), 1.25)
    if (far < radius + 14) this.#chassis.knock(0.7)
  }

  #reveal(near: boolean, far: boolean, shade: boolean) {
    this.#near.body.visible = this.#near.glass.visible = near
    this.#far.glass.visible = far
    this.#far.body.visible = far || shade
    this.#far.body.layers.mask = far ? SEEN | SHADE : SHADE
  }

  #warmUp() {
    this.#warm--
    this.#reveal(true, true, true)
    this.#halos.visible = this.#cones.visible = this.#floor.mesh.visible = this.#floats.mesh.visible = true
  }

  #show(dt: number) {
    const { camera } = this.#ctx
    const eye = this.#eye.copy(camera.position).sub(this.group.position).applyQuaternion(this.#beat.turned)
    const inside = Math.abs(eye.x) < 0.74 && eye.y > 1 && eye.y < 2.06 && eye.z > -0.86 && eye.z < 1.4
    const { open, shine } = this.#coat
    open.value += ((inside ? 1 : 0) - open.value) * ease(18, dt)
    const flat = Math.hypot(eye.x, eye.z) || 1
    shine.value.set((eye.x / flat) * 0.42, (eye.z / flat) * 0.42)
    this.#driver.hidden = inside
    this.#behind = smooth(eye.z / flat, -0.5, 0.15)
    if (this.#warm > 0) return this.#warmUp()
    const close = inside || (eye.length() * WIDE) / camera.projectionMatrix.elements[5] < this.#reach
    const here = !this.#gone
    this.#reveal(here && close, here && !close, here)
    this.#cones.visible = here && !inside && this.signals.haze * this.#behind > 0.01
    this.#halos.visible = here && !inside && this.signals.bright
    this.#floor.mesh.visible = here && this.#floats.open < 1
    if (!here) this.#floats.mesh.visible = false
  }

  #dirty(frame: Frame) {
    const { car, climate } = this.#ctx
    const { dt } = frame
    const coat = this.#coat
    const snowing = climate.weights.natal
    const rain = smooth(climate.wet, 0.5, 0.9)
    this.dirt.step(dt, car.wheels, car.speed, car.submerged, snowing, rain)
    coat.mud.value = this.dirt.mud
    coat.sand.value = this.dirt.sand
    coat.snow.value = this.dirt.snow
    coat.damp.value = this.dirt.damp
    const harm = car.damage ?? 0
    this.#soot += (smooth(harm, 0.18, 0.95) * 0.85 - this.#soot) * ease(car.submerged > 0.05 ? 5 : 1.6, dt)
    coat.soot.value = this.#soot
    if (harm < 0.1 && this.#dents.count && !car.wrecked && this.#dents.heal()) this.#chassis.knock(1.3)
    if (car.submerged > 0.05) this.#wet = true
    else if (this.#wet) {
      this.#wet = false
      this.wipe(3)
    }
    this.#wipers.step(dt, Math.max(rain, snowing > 0.3 ? snowing * 0.55 : 0))
    coat.cleared.value = this.#wipers.cleared
  }

  #vent() {
    const { position, direction } = this.exhaust
    this.body.updateMatrixWorld()
    position.copy(TIP).applyMatrix4(this.body.matrixWorld)
    direction.set(0, 0.12, 1).applyQuaternion(this.#ctx.car.quaternion).normalize()
  }

  update(frame: Frame): void {
    const { car, climate, ground } = this.#ctx
    const { dt, time } = frame
    const { rig, group, body } = this
    const beat = this.#beat
    const coat = this.#coat
    group.position.copy(car.position)
    group.quaternion.copy(car.quaternion)
    this.#gone = group.scale.y < 0.05
    beat.begin(dt, time, climate.wind)
    this.#dirty(frame)
    this.#chassis.step(rig, beat)
    this.#floats.step(beat, car.afloat === true)
    this.#running.fold = this.#floats.fold
    this.#running.step(rig, beat)
    this.#sway.step(rig, beat, this.#wipers.angle)
    this.#show(dt)
    this.#driver.step(rig, beat)
    this.#bare.step(this.#hatted ? 0 : 1, dt)
    this.#carry(dt)
    body.matrix.copy(beat.body)
    this.roof.matrix.copy(this.#chassis.roof).multiply(PERCH)
    body.matrixWorldNeedsUpdate = this.roof.matrixWorldNeedsUpdate = true
    group.updateMatrixWorld()

    this.signals.step(dt, time, car, climate)
    const { values, haze, dusk } = this.signals
    for (let i = 1; i < LAMPS.length; i++) (coat.levels as any).array[i] = values[i]
    this.#night.value = climate.night
    const veil = haze * this.#behind
    this.#haze.value.set(veil * clamp(this.signals.of('head_l') / 3, 0, 1), veil * clamp(this.signals.of('head_r') / 3, 0, 1))
    this.#ground.value = car.position.y
    coat.whirl.value = this.#running.whirl
    coat.fill.value = climate.night * 0.05
    const { weights } = climate
    let spill = 0
    for (const id of BIOMES) spill += weights[id] * FLOOR[id]
    this.#floor.spill.value = dusk * spill * 0.34
    this.#right.set(1, 0, 0).applyQuaternion(car.quaternion)
    const land = Math.min(ground.height(car.position.x, car.position.z), car.position.y + 0.4)
    this.#floor.place(car.position, car.forward, this.#right, this.#contacts, this.#running.grip, land, dt)
    this.#vent()
  }

  get #hatted() {
    for (const child of this.roof.children) if (child.visible) return true
    for (const child of this.body.children) if (child.name === 'hat seat' && child.visible) return true
    return false
  }

  #carry(dt: number) {
    const load = this.#load
    load.step(dt)
    const packed = load.full ? load.shown : null
    if (packed !== this.#packed) {
      this.#packed = packed
      stock(this.#model.near, packed)
      stock(this.#model.far, packed)
    }
    if (load.landed && !this.still) this.#chassis.knock(0.28)
    const bare = clamp(this.#bare.value, 0, 1.15)
    const { sizes, shown } = load
    for (let i = 0; i < 4; i++) SIZES[i] = shown === 'natal' && i === 0 ? sizes[i] : sizes[i] * bare
    this.#stow.step(this.rig, this.#beat, this.#chassis.roof, shown, SIZES, this.#sway)
  }

  dispose(): void {
    for (const off of this.#offs) off()
    this.#offs.length = 0
    this.group.removeFromParent()
    for (const { body, glass } of [this.#near, this.#far]) for (const mesh of [body, glass]) mesh.geometry.dispose()
    for (const mesh of [this.#halos, this.#cones]) {
      mesh.geometry.dispose()
      ;(mesh.material as THREE.Material).dispose()
    }
    this.#pieces?.forEach(({ mesh }) => mesh.geometry.dispose())
    this.#floor.dispose()
    this.#floats.dispose()
    this.signals.dispose()
    this.#coat.dispose()
    this.rig.dispose()
  }
}

const SIZES = [1, 1, 1, 1]
const PERCH = new THREE.Matrix4().makeTranslation(HAT)
