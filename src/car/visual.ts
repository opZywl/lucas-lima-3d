import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Ctx } from '../core/context'
import type { BiomeId, Frame, Quality } from '../types'
import spec from '@shared/car.json'
import { DirtMeter, Grime } from './visual_grime'
import { CarMaterials, type CarMaps, type Wiped } from './visual_materials'
import { Inertia, Rumble, Spring, Whirl, Wipers } from './visual_motion'
import { haloGeometry, spillGeometry } from './visual_glow'
import { CHANNELS, geometryIn, mergeLamps, whirlGeometry } from './visual_parts'
import { Signals, lampOf, type Side } from './visual_signals'

const REST = spec.wheels.centers.map((at) => new THREE.Vector3(...(at as [number, number, number])))
const RADIUS = spec.wheels.radius
const TRACK = spec.wheels.track
const HALF_TURN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)
const SPARE_TURN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2)
const UPWARD = new THREE.Vector3(0, 1, 0)
const FORWARD = new THREE.Vector3(0, 0, 1)
const WIPERS = { wiper_l: 0.48, wiper_r: 0.46 }
const SWEEP = 1.74
const LEAN = 0.0163
const LOADS: BiomeId[] = ['natal', 'praia', 'serra']
const FLOOR: Record<BiomeId, number> = { lucas: 0.14, natal: 0.8, praia: 0.45, serra: 0.16 }

type Source = Map<string, THREE.Object3D>

interface Turning {
  mesh: THREE.Object3D
  base: THREE.Quaternion
}

export class CarVisual {
  readonly group = new THREE.Group()
  readonly body = new THREE.Group()
  readonly exhaust = { position: new THREE.Vector3(), direction: new THREE.Vector3() }
  readonly dirt = new DirtMeter()
  readonly signals: Signals
  #ctx: Ctx
  #source: Source
  #maps: CarMaps
  #grime: Grime
  #materials!: CarMaterials
  #low = false
  #built: THREE.BufferGeometry[] = []
  #instanced: THREE.InstancedMesh[] = []
  #wheels!: THREE.InstancedMesh
  #callipers: THREE.InstancedMesh[] = []
  #discs: THREE.InstancedMesh | null = null
  #steering: Turning | null = null
  #wipers: Turning[] = []
  #cargo = new Map<BiomeId, THREE.Object3D>()
  #halo!: THREE.Mesh
  #spill!: THREE.Mesh
  #shown: BiomeId = 'lucas'
  #wanted: BiomeId = 'lucas'
  #phase: 'idle' | 'out' | 'in' = 'idle'
  #clock = 0
  #warm = 3
  #whipX = new Spring(2.9, 0.07)
  #whipZ = new Spring(2.9, 0.07)
  #leanX = new Spring(3.4, 0.22)
  #leanZ = new Spring(3.4, 0.22)
  #inertia = new Inertia()
  #rumble = new Rumble()
  #whirl = new Whirl()
  #wiping = new Wipers()
  #wet = false
  #still = false
  #off: (() => void)[] = []
  #inverse = new THREE.Quaternion()
  #hubs = REST.map((at) => at.clone())
  #at = new THREE.Vector3()
  #turn = new THREE.Quaternion()
  #euler = new THREE.Euler(0, 0, 0, 'ZYX')
  #matrix = new THREE.Matrix4()
  #one = new THREE.Vector3(1, 1, 1)

  static async create(ctx: Ctx): Promise<CarVisual> {
    const gltf = await ctx.assets.gltf('car/car.glb')
    return new CarVisual(ctx, gltf.scene)
  }

  private constructor(ctx: Ctx, scene: THREE.Object3D) {
    this.#ctx = ctx
    this.group.name = 'car'
    this.body.name = 'car_body'
    this.group.add(this.body)
    scene.updateMatrixWorld(true)
    this.#source = new Map()
    scene.traverse((node) => this.#source.set(node.name, node))
    this.#source.set('', scene)
    this.#maps = this.#textures()
    this.#grime = new Grime(this.#maps.dirt)
    this.signals = new Signals(ctx.quality)
    this.body.add(this.signals.group)
    this.#still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    this.#shown = this.#wanted = ctx.climate.biome
    this.#build(ctx.quality)
    this.#off.push(
      ctx.events.on('biome', ({ id }) => this.load(id)),
      ctx.events.on('respawn', () => this.#respawn()),
      ctx.events.on('quality', ({ quality }) => {
        if ((quality.tier === 'low') !== this.#low) this.#build(quality)
      })
    )
  }

  get cargo(): BiomeId {
    return this.#wanted
  }

  load(id: BiomeId) {
    this.#wanted = id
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
    this.#wiping.sweep(times)
  }

  wash() {
    this.dirt.set({ mud: 0, sand: 0, snow: 0, damp: 1 })
  }

  #mesh(name: string) {
    const mesh = this.#source.get(name) as THREE.Mesh | undefined
    if (!mesh?.isMesh) throw new Error(`malha do carro ausente: ${name}`)
    return mesh
  }

  #textures(): CarMaps {
    const of = (name: string) => this.#mesh(name).material as THREE.MeshStandardMaterial
    const linear = (map: THREE.Texture) => {
      map.colorSpace = THREE.NoColorSpace
      return map
    }
    return {
      shade: linear(of('body_paint').aoMap!),
      edge: linear(of('body_trim').aoMap!),
      dirt: linear(of('body_paint').normalMap!),
      grain: linear(of('body_trim').normalMap!),
      wheelNormal: linear(of('wheel_fr_mesh').normalMap!),
      wheelShade: linear(of('wheel_fr_mesh').aoMap!),
      wheelLetters: linear(of('suspension_trim').aoMap!),
      dash: of('light_interior_mesh').emissiveMap!,
      fir: of('cargo_natal_fir').map!,
      contact: linear(of('contact_mesh').map!)
    }
  }

  #geometry(name: string, space = '') {
    const geometry = geometryIn(this.#mesh(name), this.#source.get(space)!)
    this.#built.push(geometry)
    return geometry
  }

  #part(name: string, material: THREE.Material, options: { space?: string; parent?: THREE.Object3D; cast?: boolean; receive?: boolean } = {}) {
    const mesh = new THREE.Mesh(this.#geometry(name, options.space), material)
    mesh.name = `car_${name}`
    mesh.castShadow = options.cast ?? false
    mesh.receiveShadow = options.receive ?? true
    ;(options.parent ?? this.body).add(mesh)
    return mesh
  }

  #merged(names: string[], material: THREE.Material, name: string) {
    const geometry = mergeGeometries(names.map((each) => geometryIn(this.#mesh(each), this.#source.get('')!)))
    this.#built.push(geometry)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = `car_${name}`
    mesh.castShadow = mesh.receiveShadow = true
    this.body.add(mesh)
  }

  #copies(geometry: THREE.BufferGeometry, material: THREE.Material, count: number, name: string, cast: boolean) {
    const mesh = new THREE.InstancedMesh(geometry, material, count)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.name = `car_${name}`
    mesh.castShadow = cast
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    this.group.add(mesh)
    this.#instanced.push(mesh)
    return mesh
  }

  #pivot(name: string): Turning {
    const from = this.#source.get(name)!
    const holder = new THREE.Group()
    holder.name = `car_${name}`
    holder.position.copy(from.position)
    holder.quaternion.copy(from.quaternion)
    this.body.add(holder)
    return { mesh: holder, base: from.quaternion.clone() }
  }

  #clear() {
    for (const mesh of this.#instanced) {
      mesh.removeFromParent()
      mesh.dispose()
    }
    for (const child of [...this.body.children]) if (child !== this.signals.group) child.removeFromParent()
    for (const child of [...this.group.children]) if (child !== this.body) child.removeFromParent()
    for (const geometry of this.#built) geometry.dispose()
    this.#materials?.dispose()
    this.#built.length = this.#instanced.length = this.#callipers.length = this.#wipers.length = 0
    this.#steering = this.#discs = null
    this.#cargo.clear()
  }

  #build(quality: Quality) {
    this.#clear()
    const low = (this.#low = quality.tier === 'low')
    const make = (this.#materials = new CarMaterials(this.#maps, this.#grime, low))
    const wiped = Object.entries(WIPERS).map(([name, reach]): Wiped => {
      const node = this.#source.get(name)!
      const axis = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(node.quaternion)
      return { pivot: node.position.clone(), along: axis(1, 0, 0), up: axis(0, 1, 0), reach, until: SWEEP }
    })
    const glass = make.glass(wiped)
    const wheel = make.wheel()
    if (low) {
      this.#merged(['lod1_black', 'lod1_white'], make.paint(), 'paint')
      this.#merged(['lod1_trim', 'lod1_cabin', 'lod1_under', 'lod1_marks'], make.trim(), 'trim')
      this.#part('lod1_glass', glass, { receive: false })
      this.#wheels = this.#copies(this.#geometry('lod1_wheel'), wheel, 5, 'wheels', true)
    } else {
      this.#part('body_paint', make.paint(), { cast: true })
      this.#part('body_trim', make.trim(), { cast: true })
      this.#part('body_cabin', make.cabin())
      this.#part('glass_glass', glass, { receive: false })
      this.#part('suspension_trim', make.moving('suspension'), { parent: this.group })
      const plain = make.moving()
      this.#steering = this.#pivot('steering_wheel')
      this.#part('steering_wheel_cabin', plain, { space: 'steering_wheel', parent: this.#steering.mesh })
      for (const name of Object.keys(WIPERS)) {
        const arm = this.#pivot(name)
        this.#part(`${name}_trim`, plain, { space: name, parent: arm.mesh })
        this.#wipers.push(arm)
      }
      const whip = this.#pivot('antenna')
      this.#part('antenna_trim', make.moving('antenna'), { space: 'antenna', parent: whip.mesh })
      this.#wheels = this.#copies(this.#geometry('wheel_fr_mesh', 'wheel_fr'), wheel, 5, 'wheels', true)
      const disc = whirlGeometry()
      this.#built.push(disc)
      this.#discs = this.#copies(disc, make.whirling(), 4, 'whirl', false)
      this.#discs.renderOrder = 1
      for (const name of ['calliper_fl', 'calliper_fr']) this.#callipers.push(this.#copies(this.#geometry(`${name}_trim`, name), plain, 2, name, false))
    }
    const lamps = CHANNELS.map((channel) => lampOf(this.#mesh(`light_${channel}_mesh`), channel))
    const light = mergeLamps(lamps, this.#source.get('')!)
    this.#built.push(light)
    const lit = new THREE.Mesh(light, make.lamps())
    lit.name = 'car_lamps'
    this.body.add(lit)
    this.#part('light_interior_mesh', make.screens(), { receive: false })
    const cargo = make.cargo()
    for (const id of LOADS) {
      const holder = new THREE.Group()
      holder.name = `car_cargo_${id}`
      this.#part(`cargo_${id}_cargo`, cargo, { parent: holder, cast: true })
      if (id === 'natal') {
        this.#part('cargo_natal_fir', make.fir(), { parent: holder, cast: !low })
        this.#part('cargo_natal_bulb', make.bulbs(), { parent: holder })
      }
      this.body.add(holder)
      this.#cargo.set(id, holder)
    }
    const shade = this.#part('contact_mesh', make.contact(), { parent: this.group, receive: false })
    shade.frustumCulled = false
    shade.renderOrder = -1
    this.#halo = this.#layer(haloGeometry(), make.halo(), 'halo', this.body, 7)
    this.#spill = this.#layer(spillGeometry(), make.spill(), 'spill', this.group, 0)
    this.#warm = 3
  }

  #layer(geometry: THREE.BufferGeometry, material: THREE.Material, name: string, parent: THREE.Object3D, order: number) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = `car_${name}`
    mesh.frustumCulled = false
    mesh.renderOrder = order
    parent.add(mesh)
    this.#built.push(geometry)
    return mesh
  }

  #respawn() {
    this.hazard(4.2)
    this.#inertia.reset()
    for (const spring of [this.#whipX, this.#whipZ, this.#leanX, this.#leanZ]) spring.reset(spring.value * 0.5)
    this.#whipX.speed += 2.4
    this.#leanZ.speed += 0.5
  }

  #carry(dt: number) {
    const { pop } = this.#materials
    if (this.#warm > 0) {
      this.#warm--
      pop.value = this.#warm > 0 ? 0 : 1
      if (this.#warm > 0) return
    }
    if (this.#phase === 'idle' && this.#shown !== this.#wanted) {
      this.#phase = 'out'
      this.#clock = 0
    }
    this.#clock += dt
    if (this.#phase === 'out') {
      const t = this.#still ? 1 : Math.min(1, this.#clock / 0.17)
      pop.value = (1 - t) * (1 + 1.25 * t)
      if (t === 1) {
        this.#shown = this.#wanted
        this.#phase = 'in'
        this.#clock = 0
      }
    } else if (this.#phase === 'in') {
      const done = this.#still || this.#clock >= 0.9
      pop.value = done ? 1 : 1 - Math.exp(-7.5 * this.#clock) * Math.cos(12.5 * this.#clock)
      if (done) this.#phase = 'idle'
    }
    for (const [id, holder] of this.#cargo) holder.visible = id === this.#shown && pop.value > 0.002
  }

  #place(index: number, mesh: THREE.InstancedMesh, spin: number, steer: number, roll: number, flip: boolean, slot = index) {
    this.#turn.setFromEuler(this.#euler.set(-spin, steer, roll))
    if (flip) this.#turn.multiply(HALF_TURN)
    mesh.setMatrixAt(slot, this.#matrix.compose(this.#hubs[index], this.#turn, this.#one))
  }

  update(frame: Frame): void {
    const { car, climate } = this.#ctx
    const { dt } = frame
    const make = this.#materials
    const { wheels } = car
    this.group.position.copy(car.position)
    this.group.quaternion.copy(car.quaternion)
    this.#inverse.copy(car.quaternion).invert()
    make.ground.value = car.position.y

    let grip = 0
    for (let i = 0; i < 4; i++) {
      this.#hubs[i].copy(wheels[i].center).sub(car.position).applyQuaternion(this.#inverse)
      this.#at.copy(wheels[i].contactPoint).sub(car.position).applyQuaternion(this.#inverse)
      make.footprint.value.setComponent(i, this.#at.y)
      if (wheels[i].contact) grip += 0.25
    }
    const [fl, fr, rl, rr] = this.#hubs
    const front = Math.atan2(fr.y - fl.y, TRACK)
    const rear = Math.atan2(rr.y - rl.y, TRACK)
    make.travel.value.set(fl.y - RADIUS, fr.y - RADIUS, rl.y - RADIUS, rr.y - RADIUS)
    for (let i = 0; i < 4; i++) {
      const roll = i < 2 ? front : rear
      this.#place(i, this.#wheels, wheels[i].spin, wheels[i].steer, roll, i % 2 === 0)
      this.#discs?.setMatrixAt(i, this.#matrix)
      const calliper = this.#callipers[i % 2]
      if (calliper) this.#place(i, calliper, 0, wheels[i].steer, roll, false, i >> 1)
    }
    this.#turn.setFromAxisAngle(this.#at.set(1, 0, 0), 0.62).premultiply(SPARE_TURN)
    this.#at.fromArray(spec.spare.position)
    this.#at.y += this.#rumble.y
    this.#wheels.setMatrixAt(4, this.#matrix.compose(this.#at, this.#turn, this.#one))
    this.#wheels.instanceMatrix.needsUpdate = true
    this.#whirl.step(wheels, dt)
    for (let i = 0; i < 4; i++) (make.whirl as any).array[i] = this.#whirl.blur[i]
    if (this.#discs) {
      this.#discs.instanceMatrix.needsUpdate = true
      this.#discs.visible = this.#warm > 0 || this.#whirl.peak > 0.02
    }
    for (const calliper of this.#callipers) calliper.instanceMatrix.needsUpdate = true

    this.#rumble.step(frame, car)
    this.body.position.y = this.#rumble.y
    this.body.rotation.set(this.#rumble.pitch, 0, this.#rumble.roll)
    this.#steering?.mesh.quaternion.copy(this.#steering.base).multiply(this.#turn.setFromAxisAngle(FORWARD, car.steer * spec.steering.turns))

    const pull = this.#inertia.step(car, dt)
    const breeze = Math.min(1, car.speed / 34)
    const flap = Math.sin(frame.time * 31) * 0.012 * breeze + Math.sin(frame.time * 1.9) * 0.004
    make.whip.value.set(this.#whipX.step(THREE.MathUtils.clamp(-pull.x * 0.024, -0.42, 0.42) + flap, dt), this.#whipZ.step(THREE.MathUtils.clamp(-pull.z * 0.024, -0.42, 0.42) + breeze * breeze * 0.24, dt))
    make.lean.value.set(this.#leanX.step(THREE.MathUtils.clamp(-pull.x * 0.0035, -0.05, 0.05), dt), this.#leanZ.step(THREE.MathUtils.clamp(-pull.z * 0.0035, -0.05, 0.05) + breeze * 0.012, dt))
    make.gust.value = breeze

    this.signals.step(frame, car, climate)
    for (let i = 0; i < this.signals.values.length; i++) (make.levels as any).array[i] = this.signals.values[i]
    this.signals.ground.value = car.position.y
    const { weights } = climate
    const pale = weights.lucas * FLOOR.lucas + weights.natal * FLOOR.natal + weights.praia * FLOOR.praia + weights.serra * FLOOR.serra
    make.night.value = climate.night
    make.spilled.value = climate.night * pale * make.weight.value * 0.42
    this.#spill.visible = this.#warm > 0 || (climate.night > 0.1 && this.signals.busy)
    this.#halo.visible = this.#warm > 0 || this.signals.busy
    make.dash.value = this.signals.dash
    make.cabinGlow.value = this.signals.cabin
    make.dials.value.set((car.speed * 3.6) / 120, car.rpm)
    make.street.value = climate.night * (climate.weights.lucas * 1.9 + 0.35)
    make.fill.value = climate.night * 0.045
    make.twinkle.value = 0.35 + climate.night * 0.65
    make.weight.value += (grip - make.weight.value) * (1 - Math.exp(-dt * 11))

    const snowing = climate.weights.natal
    const rain = THREE.MathUtils.smoothstep(climate.wet, 0.5, 0.9)
    this.dirt.step(dt, wheels, car.speed, car.submerged, snowing, rain)
    this.#grime.mud.value = this.dirt.mud
    this.#grime.sand.value = this.dirt.sand
    this.#grime.snow.value = this.dirt.snow
    this.#grime.damp.value = this.dirt.damp
    if (car.submerged > 0.05) this.#wet = true
    else if (this.#wet) {
      this.#wet = false
      this.wipe(3)
    }
    this.#wiping.step(dt, Math.max(rain, snowing > 0.3 ? snowing * 0.55 : 0))
    make.cleared.value = this.#wiping.cleared
    const swing = this.#wiping.angle * SWEEP
    const lean = Math.sin(swing) ** 2 * LEAN
    for (const arm of this.#wipers) {
      arm.mesh.quaternion.copy(arm.base).multiply(this.#turn.setFromAxisAngle(FORWARD, swing)).multiply(this.#turn.setFromAxisAngle(UPWARD, lean))
    }
    this.#carry(dt)

    const { position, direction } = spec.exhaust
    this.exhaust.position.fromArray(position).applyQuaternion(car.quaternion).add(car.position)
    this.exhaust.direction.fromArray(direction).applyQuaternion(car.quaternion)
  }

  dispose(): void {
    for (const off of this.#off) off()
    this.#off.length = 0
    this.#clear()
    this.signals.dispose()
    this.group.removeFromParent()
  }
}
