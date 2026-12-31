import * as THREE from 'three/webgpu'
import { magic, type MagicName } from '../../audio/magic.ts'
import type { Sight } from '../../core/sight.ts'
import type { World } from '../../world/world.ts'
import { createDials, RINGS, type Dials } from '../dials.ts'
import { fixed, flesh } from '../flesh.ts'
import type { Eyrie } from '../griffin/eyrie.ts'
import type { Pack } from '../pack.ts'
import { starSkin } from '../skin.ts'
import { starGeometry, starLight } from '../stars.ts'
import { veilGeometry, veilSkin } from '../veil.ts'
import { ARCH_LIFE, archGeometry, archLight, FROM } from './arch.ts'
import { ready, type Scene } from './chance.ts'
import { Manners } from './manners.ts'
import type { Stand } from './path.ts'
import { LEVEL, STANDS, WORLDS } from './plan.ts'
import { Shins } from './shins.ts'
import { Stag, type Cue } from './stag.ts'
import { Waves } from './waves.ts'

type Voice = [name: MagicName, volume: number, more: number, rate: number]

const NEAR = { low: 0, medium: 90, high: 150, ultra: 210 }
const BULK = 34
const GLASS = 280
const CROSSING = 22.5
const SHAKE = 150
const GLITTER = 10
const MIST: [number, number, number] = [0.62, 0.72, 1]
const VOICES: Record<Cue, Voice[]> = {
  step: [['aetherStep', 0.35, 0.65, 1]],
  sip: [['aetherStep', 0.3, 0, 1.5]],
  shake: [['starfall', 0.9, 0, 1]],
  call: [['aetherCall', 1, 0, 1]],
  paw: [['aetherStep', 0.55, 0, 1.24]],
  spring: [['aetherStep', 0.9, 0, 0.84], ['starfall', 1, 0, 0.86]],
  land: [['aetherStep', 0.9, 0.04, 0.64]],
  bless: [['starfall', 0.85, 0, 1.12]]
}

const place = { x: 0, y: 0, z: 0 }
const spot = new Float32Array(6)
const visitor = { x: 0, y: 0, z: 0, speed: 0, lights: false }

export class Guardian {
  readonly group = new THREE.Group()
  readonly glass = new THREE.Group()
  readonly stag: Stag
  readonly dials: Dials
  readonly manners: Manners
  #world: World
  #eyrie: Eyrie
  #levels: THREE.BufferGeometry[]
  #body: THREE.Mesh
  #arches: THREE.Mesh[] = []
  #waves = new Waves()
  #shins = new Shins()
  #scene: Scene
  #marks: Record<Stand, number> | null = null
  #ring = 0
  #breaths = 0
  #under = false
  #flight = ARCH_LIFE
  #glitter = 0
  #spray = 0
  #joy = 0
  #asked = false
  #hung: number[]

  constructor(world: World, pack: Pack, noise: THREE.Texture, eyrie: Eyrie) {
    this.#world = world
    this.#eyrie = eyrie
    this.stag = new Stag(pack.bones)
    this.#hung = WORLDS.map(({ name }) => this.stag.bones.index(name))
    this.stag.cue = (cue, x, y, z, power) => this.#heard(cue, x, y, z, power)
    this.manners = new Manners(this.stag)
    this.#scene = { due: null, flight: null, x: 0, y: 0, z: 0, carried: false }
    this.stag.clear = (waited) => ready(this.stag.path.stand, this.#scene, waited)
    this.dials = createDials(pack.bones.length)
    this.#levels = pack.levels.map(flesh)
    const veil = veilGeometry(pack)
    const stars = starGeometry(this.stag.bones)
    const arch = archGeometry()
    this.group.name = 'aetherion'
    this.#body = fixed(new THREE.Mesh(this.#levels[0], starSkin(this.dials, noise, pack.span)), 'aetherion', this.group)
    fixed(new THREE.Mesh(veil, veilSkin(this.dials, noise)), 'aurora', this.group).renderOrder = 2
    fixed(new THREE.Mesh(stars, starLight(this.dials, noise)), 'constellation', this.group).renderOrder = 3
    this.#arches.push(fixed(new THREE.Mesh(arch, archLight(this.dials, noise)), 'rainbow', this.group))
    if (world.engine.water.mirrors[0]?.target) {
      this.glass.name = 'mirror ether'
      fixed(new THREE.Mesh(this.#levels[1], starSkin(this.dials, noise, pack.span, true)), 'mirror aetherion', this.glass)
      fixed(new THREE.Mesh(veil, veilSkin(this.dials, noise, true)), 'mirror aurora', this.glass).renderOrder = 2
      fixed(new THREE.Mesh(stars, starLight(this.dials, noise, true)), 'mirror constellation', this.glass).renderOrder = 3
      this.#arches.push(fixed(new THREE.Mesh(arch, archLight(this.dials, noise, true)), 'mirror rainbow', this.glass))
    }
    for (const mesh of this.#arches) mesh.renderOrder = 2
    this.#write()
  }

  get calling() {
    return this.stag.act === 'sing' && this.stag.clock > 0.9
  }

  rain(on: boolean) {
    this.stag.festive = on ? 1 : 0
    this.#asked = on
  }

  hang(i: number, out: THREE.Vector3) {
    const { wp } = this.stag.bones
    const at = this.#hung[i % this.#hung.length] * 3
    return out.set(wp[at], wp[at + 1] - 3, wp[at + 2])
  }

  cheer() {
    this.#joy = 1
    this.stag.pulse.fill(0)
  }

  thank() {
    this.rain(false)
    this.stag.answer('bow')
  }

  greet() {
    this.stag.reset()
    this.stag.path.eager = true
    this.#flight = ARCH_LIFE
    this.#glitter = 0
    for (const ring of this.dials.rings.array as THREE.Vector4[]) ring.z = 9
  }

  #heard(cue: Cue, x: number, y: number, z: number, power: number) {
    if (cue === 'step') this.#ripple(x, z, 0.45 + power * 0.55)
    if (cue === 'sip' || cue === 'spring' || cue === 'land') this.#ripple(x, z, power)
    if (cue === 'paw') this.#ripple(x, z, 1.1)
    if (cue === 'spring' || cue === 'land') this.#splash(cue, x, z, power)
    if (cue === 'bless') this.#anoint(x, y, z)
    place.x = x
    place.y = y
    place.z = z
    const take = cue === 'call' && this.stag.festive ? 0 : undefined
    for (const [name, volume, more, rate] of VOICES[cue]) magic.play(name, { position: place, volume: volume + power * more, rate, take })
  }

  #ripple(x: number, z: number, power: number) {
    const rings = this.dials.rings.array as THREE.Vector4[]
    rings[this.#ring].set(x, z, 0, power)
    this.#ring = (this.#ring + 1) % RINGS
  }

  #splash(cue: Cue, x: number, z: number, power: number) {
    const { blast, engine, rig } = this.#world
    const { position } = engine.ctx.car
    this.#waves.start(x, z, power)
    blast?.show.crown(x, LEVEL, z, 20, 7 + power * 4, 0.9 + power * 0.5, MIST)
    blast?.show.stars(x, LEVEL + 0.8, z, 12, 9 + power * 2, 0.5)
    const near = 1 - Math.hypot(position.x - x, position.z - z) / SHAKE
    if (cue === 'land' && near > 0) rig.kick(near * power * 0.24)
  }

  #anoint(x: number, y: number, z: number) {
    const { position } = this.#world.engine.ctx.car
    const { mouth, gust } = this.dials
    mouth.value.set(x, y, z, 0)
    gust.value.set((position.x - x) / 3.8, (position.y + 1 - y) / 3.8, (position.z - z) / 3.8)
    this.#glitter = GLITTER
    this.#spray = 0.9
  }

  #shimmer(dt: number) {
    if (this.#glitter <= 0) return
    this.#glitter -= dt
    this.#spray -= dt
    const show = this.#world.blast?.show
    if (this.#spray > 0 || !show) return
    const { position, forward, speed } = this.#world.engine.ctx.car
    const moving = Math.abs(speed) > 2
    this.#spray = moving ? 0.07 : 0.16
    const long = moving ? -2.1 : (Math.random() - 0.5) * 3.6
    const side = (Math.random() - 0.5) * 2.2
    show.spark(position.x + forward.x * long - forward.z * side, position.y + (moving ? 0 : 0.6) + Math.random() * 1.1, position.z + forward.z * long + forward.x * side, 0.2)
  }

  #breathe(dt: number) {
    const { stag, dials } = this
    const { mouth, gust, swell } = dials
    mouth.value.w += dt
    swell.value = 0.24 * Math.sin(stag.breath * Math.PI * 2)
    const count = Math.floor(stag.breath + 0.72)
    if (count === this.#breaths) return
    this.#breaths = count
    if (this.#glitter > GLITTER - 2.6) return
    stag.spot('head', 0, 30, -20.6, spot)
    stag.bones.spot(stag.bones.index('head'), 0, 29.4, -22.6, spot, 3)
    mouth.value.set(spot[0], spot[1], spot[2], 0)
    gust.value.set((spot[3] - spot[0]) / 2, (spot[4] - spot[1]) / 2, (spot[5] - spot[2]) / 2)
  }

  #pass() {
    const { car, events } = this.#world.engine.ctx
    const { here } = this.stag
    const x = car.position.x - here.x
    const z = car.position.z - here.z
    const c = Math.cos(here.yaw)
    const s = Math.sin(here.yaw)
    const under = Math.abs(x * c - z * s) < 3.4 && Math.abs(x * s + z * c) < 7.5 && car.position.y < LEVEL + 12
    if (under && !this.#under) events.emit('wonder', { id: 'underaether' })
    this.#under = under
  }

  #touch(dt: number) {
    const { engine, vehicle, blast, rig } = this.#world
    const { car } = engine.ctx
    const { x, y, z } = car.position
    if (vehicle.ride) return
    const hit = this.#waves.step(dt, x, y, z, car.afloat === true, vehicle.body)
    if (hit > 0.4) rig.kick(hit * 0.12)
    if (!this.#shins.step(dt, this.stag.bones, this.stag.limbs, car.position, car.forward, vehicle.body)) return
    const { bump } = this.#shins
    blast?.show.stars(bump.x, bump.y + 0.7, bump.z, 6 + bump.force * 8, 5, 0.34)
    rig.kick(bump.force * 0.35)
    place.x = bump.x
    place.y = bump.y
    place.z = bump.z
    magic.play('aetherStep', { position: place, volume: 0.3 + bump.force * 0.4, rate: 1.7 })
  }

  #answer(dt: number) {
    this.#joy *= Math.exp(-1.8 * dt)
    if (!this.#asked) return
    const { stag } = this
    if (stag.act === 'sing' || stag.answer('sing')) this.#asked = false
    else stag.hurry()
  }

  #watch(dt: number) {
    const { stag, manners } = this
    this.#answer(dt)
    const { engine, vehicle, rails } = this.#world
    const { car } = engine.ctx
    const { position } = car
    const { sense } = stag
    const { griffin, day } = this.#eyrie
    const scene = this.#scene
    if (rails && !this.#marks) {
      const mark = (stand: Stand) => rails.line.near(STANDS[stand].at[0] + STANDS[stand].way[0] * CROSSING, STANDS[stand].at[1] + STANDS[stand].way[1] * CROSSING)
      const marks = (this.#marks = { south: mark('south'), north: mark('north') })
      scene.due = (stand) => rails.table.due(marks[stand])
    }
    scene.x = sense.x = position.x
    scene.y = sense.y = position.y
    scene.z = sense.z = position.z
    scene.carried = vehicle.ride !== null && !rails?.boarding.riding
    scene.flight = griffin.aloft ? griffin.trip : null
    sense.near = true
    if (stag.act === 'leap') day.hold = 1
    else if (stag.act === 'ready' && rails && stag.clock > 4 && rails.table.due(this.#marks![stag.path.stand]) < 20) {
      const engineAt = rails.train.poses[0]
      sense.x = engineAt.x
      sense.y = engineAt.y
      sense.z = engineAt.z
    }
    visitor.x = position.x
    visitor.y = position.y
    visitor.z = position.z
    visitor.speed = Math.abs(car.speed)
    visitor.lights = car.lights
    manners.step(dt, visitor)
  }

  #write() {
    const { stag, dials } = this
    const { rows } = stag.bones
    const list = dials.bones.array as THREE.Vector4[]
    for (let i = 0, o = 0; i < list.length; i++, o += 4) list[i].set(rows[o], rows[o + 1], rows[o + 2], rows[o + 3])
    dials.blink.value = stag.blink
    dials.shine.value = 1 + stag.flare * 0.75 + this.#joy * 0.5
    dials.drift.value.fromArray(stag.drift)
    dials.heart.value.fromArray(stag.heart)
    dials.pulse.value.fromArray(stag.pulse)
    const feet = dials.feet.array as THREE.Vector4[]
    for (let i = 0; i < 4; i++) {
      const at = feet[i]
      const lit = stag.feet.air[i] ? 0 : 1
      at.set(stag.feet.x[i], stag.feet.y[i], stag.feet.z[i], at.w + (lit - at.w) * 0.12)
    }
  }

  #paint(dt: number) {
    const { stag, dials } = this
    const { leap } = stag
    this.#flight += dt
    if (stag.act === 'leap' && leap.time > FROM && this.#flight > ARCH_LIFE) {
      this.#flight = leap.time
      dials.arch.value.set(leap.origin.x, leap.origin.z, Math.sin(leap.origin.yaw), Math.cos(leap.origin.yaw))
    }
    dials.flight.value = this.#flight
    for (const mesh of this.#arches) mesh.visible = this.#flight < ARCH_LIFE
  }

  update(dt: number, far: number, sight: Sight) {
    const { stag, dials } = this
    const { engine, ui } = this.#world
    this.#watch(dt)
    stag.step(dt)
    this.#pass()
    this.#touch(dt)
    this.#shimmer(dt)
    this.#paint(dt)
    for (const ring of dials.rings.array as THREE.Vector4[]) ring.z += dt
    this.#breathe(dt)
    this.group.visible = this.#flight < ARCH_LIFE || sight.sees(stag.here.x, LEVEL + 18, stag.here.z, BULK)
    this.glass.visible = far < GLASS && engine.water.mirrors[0]?.shine.value > 0
    if (!this.group.visible && !this.glass.visible) return
    dials.lively.value = ui.settings.reduced ? 0.3 : 1
    this.#write()
    this.#body.geometry = this.#levels[far < NEAR[engine.ctx.quality.tier] ? 0 : 1]
  }

  hide() {
    this.group.visible = this.glass.visible = false
  }

  dispose() {
    for (const home of [this.group, this.glass]) {
      home.traverse((node) => {
        const mesh = node as THREE.Mesh
        if (!mesh.isMesh) return
        mesh.geometry.dispose()
        ;(mesh.material as THREE.Material).dispose()
      })
      home.removeFromParent()
    }
    for (const level of this.#levels) level.dispose()
  }
}
