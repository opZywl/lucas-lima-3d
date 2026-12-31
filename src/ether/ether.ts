import * as THREE from 'three/webgpu'
import { PATCHES } from '../core/assets'
import { rest } from '../core/rest.ts'
import { Sight } from '../core/sight.ts'
import { magic } from '../audio/magic.ts'
import type { Frame } from '../types.ts'
import type { World } from '../world/world.ts'
import { createDials, RINGS, type Dials } from './dials.ts'
import { openPack, type Level, type Pack } from './pack.ts'
import { starSkin } from './skin.ts'
import { LEVEL } from './stag/plan.ts'
import { Stag, type Cue } from './stag/stag.ts'
import { starGeometry, starLight } from './stars.ts'
import { veilGeometry, veilSkin } from './veil.ts'

const WAKE = 420
const NEAR = { low: 0, medium: 90, high: 150, ultra: 210 }
const BULK = 34
const LONELY = 25
const GLASS = 280
const LEAP = 60
const place = { x: 0, y: 0, z: 0 }
const spot = new Float32Array(6)

function flesh({ vertices, position, normal, skin, dye, coat, index }: Level) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 4, true))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true))
  geometry.setAttribute('skin', new THREE.BufferAttribute(skin, 4, true))
  geometry.setAttribute('dye', new THREE.BufferAttribute(dye, 4, true))
  geometry.setAttribute('coat', new THREE.BufferAttribute(coat, 4, true))
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4)
  geometry.userData.vertices = vertices
  return geometry
}

export class Ether {
  readonly group = new THREE.Group()
  readonly stag: Stag
  readonly dials: Dials
  #world: World
  #levels: THREE.BufferGeometry[]
  #body: THREE.Mesh
  #glass = new THREE.Group()
  #sight = new Sight()
  #ring = 0
  #breaths = 0
  #lonely = LONELY
  #under = false
  #was = new THREE.Vector3()

  static async create(world: World): Promise<Ether> {
    const { assets } = world.engine.ctx
    const [data, noise] = await Promise.all([assets.binary('ether/stag.bin'), assets.planes(...PATCHES)])
    const pack = await openPack(data)
    assets.forget('ether/stag.bin')
    const pause = rest()
    if (pause) await pause
    const ether = new Ether(world, pack, noise)
    const { mirrors, warm } = world.engine.water
    if (mirrors[0]?.target) mirrors[0].add(ether.#glass, warm).catch((error) => console.warn('ether', error))
    return ether
  }

  private constructor(world: World, pack: Pack, noise: THREE.Texture) {
    this.#world = world
    this.stag = new Stag(pack.bones)
    this.stag.cue = (cue, x, y, z, power) => this.#heard(cue, x, y, z, power)
    this.dials = createDials(pack.bones.length)
    this.#levels = pack.levels.map(flesh)
    this.group.name = 'ether'
    this.#body = this.#add(new THREE.Mesh(this.#levels[0], starSkin(this.dials, noise, pack.span)), 'aetherion')
    const veil = veilGeometry(pack)
    const stars = starGeometry(this.stag.bones)
    this.#add(new THREE.Mesh(veil, veilSkin(this.dials, noise)), 'aurora').renderOrder = 2
    this.#add(new THREE.Mesh(stars, starLight(this.dials, noise)), 'constellation').renderOrder = 3
    if (world.engine.water.mirrors[0]?.target) {
      this.#glass.name = 'mirror ether'
      this.#add(new THREE.Mesh(this.#levels[1], starSkin(this.dials, noise, pack.span, true)), 'mirror aetherion', this.#glass)
      this.#add(new THREE.Mesh(veil, veilSkin(this.dials, noise, true)), 'mirror aurora', this.#glass).renderOrder = 2
      this.#add(new THREE.Mesh(stars, starLight(this.dials, noise, true)), 'mirror constellation', this.#glass).renderOrder = 3
    }
    this.#write()
  }

  #add<T extends THREE.Mesh>(mesh: T, name: string, home: THREE.Group = this.group) {
    mesh.name = name
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.castShadow = mesh.receiveShadow = false
    home.add(mesh)
    return mesh
  }

  #greet() {
    this.stag.reset()
    for (const ring of this.dials.rings.array as THREE.Vector4[]) ring.z = 9
    this.#lonely = 0
  }

  #heard(cue: Cue, x: number, y: number, z: number, power: number) {
    if (cue === 'step' || cue === 'sip') this.#ripple(x, z, cue === 'sip' ? power : 0.45 + power * 0.55)
    if (cue !== 'step') return
    place.x = x
    place.y = y
    place.z = z
    magic.play('aetherStep', { position: place, volume: 0.35 + power * 0.65 })
  }

  #ripple(x: number, z: number, power: number) {
    const rings = this.dials.rings.array as THREE.Vector4[]
    rings[this.#ring].set(x, z, 0, power)
    this.#ring = (this.#ring + 1) % RINGS
  }

  #breathe(dt: number) {
    const { stag, dials } = this
    const { mouth, gust, swell } = dials
    mouth.value.w += dt
    swell.value = 0.24 * Math.sin(stag.breath * Math.PI * 2)
    const count = Math.floor(stag.breath + 0.72)
    if (count === this.#breaths) return
    this.#breaths = count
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

  #write() {
    const { stag, dials } = this
    const { rows } = stag.bones
    const list = dials.bones.array as THREE.Vector4[]
    for (let i = 0, o = 0; i < list.length; i++, o += 4) list[i].set(rows[o], rows[o + 1], rows[o + 2], rows[o + 3])
    dials.blink.value = stag.blink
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

  update({ dt }: Frame) {
    const { stag, dials, group } = this
    const { engine, ui } = this.#world
    const { camera, car, quality } = engine.ctx
    const eye = camera.position
    const far = Math.hypot(eye.x - stag.here.x, eye.z - stag.here.z)
    if (far > WAKE) {
      group.visible = this.#glass.visible = false
      this.#lonely += dt
      return
    }
    const jumped = this.#was.distanceToSquared(car.position) > LEAP * LEAP
    this.#was.copy(car.position)
    if (this.#lonely > LONELY || jumped) this.#greet()
    this.#lonely = 0
    const step = Math.min(dt, 0.05)
    const { sense } = stag
    sense.x = car.position.x
    sense.y = car.position.y
    sense.z = car.position.z
    sense.near = true
    stag.step(step)
    this.#pass()
    for (const ring of dials.rings.array as THREE.Vector4[]) ring.z += step
    this.#breathe(step)
    this.#sight.aim(camera)
    group.visible = this.#sight.sees(stag.here.x, LEVEL + 18, stag.here.z, BULK)
    this.#glass.visible = far < GLASS && engine.water.mirrors[0]?.shine.value > 0
    if (!group.visible && !this.#glass.visible) return
    dials.lively.value = ui.settings.reduced ? 0.3 : 1
    this.#write()
    const near = far < NEAR[quality.tier]
    this.#body.geometry = this.#levels[near ? 0 : 1]
  }

  dispose() {
    for (const home of [this.group, this.#glass]) {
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
