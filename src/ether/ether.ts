import * as THREE from 'three/webgpu'
import { PATCHES } from '../core/assets'
import { rest } from '../core/rest.ts'
import { Sight } from '../core/sight.ts'
import type { Frame } from '../types.ts'
import type { World } from '../world/world.ts'
import { Eyrie } from './griffin/eyrie.ts'
import { Ferry } from './griffin/ferry.ts'
import { openPack, type Pack } from './pack.ts'
import { Guardian } from './stag/guardian.ts'

const BEASTS = ['ether/stag.bin', 'ether/griffin.bin'] as const
const WAKE = 420
const LONELY = 25
const LEAP = 60

export class Ether {
  readonly group = new THREE.Group()
  readonly guardian: Guardian
  readonly eyrie: Eyrie
  readonly ferry: Ferry
  #world: World
  #sight = new Sight()
  #lonely = LONELY
  #was = new THREE.Vector3()
  #deaf: () => void

  static async create(world: World): Promise<Ether> {
    const { assets } = world.engine.ctx
    const [data, wild, noise] = await Promise.all([assets.binary(BEASTS[0]), assets.binary(BEASTS[1]), assets.planes(...PATCHES)])
    const packs = await Promise.all([openPack(data), openPack(wild)])
    for (const name of BEASTS) assets.forget(name)
    const pause = rest()
    if (pause) await pause
    const ether = new Ether(world, packs, noise)
    const { mirrors, warm } = world.engine.water
    if (mirrors[0]?.target) mirrors[0].add(ether.guardian.glass, warm).catch((error) => console.warn('ether', error))
    return ether
  }

  private constructor(world: World, [tame, wild]: Pack[], noise: THREE.Texture) {
    this.#world = world
    this.group.name = 'ether'
    this.eyrie = new Eyrie(wild, noise)
    this.guardian = new Guardian(world, tame, noise, this.eyrie)
    this.group.add(this.eyrie.group, this.guardian.group)
    this.ferry = new Ferry(world, this.eyrie, this.group)
    const { events, car } = world.engine.ctx
    this.#deaf = events.on('horn', () => {
      if (!this.ferry.honk()) this.eyrie.day.honk(car.position)
      this.guardian.manners.honk(car.position)
    })
  }

  get stag() {
    return this.guardian.stag
  }

  get dials() {
    return this.guardian.dials
  }

  update({ dt }: Frame) {
    const { eyrie, ferry, guardian } = this
    const { engine, ui } = this.#world
    const { camera, car, quality } = engine.ctx
    const { here } = guardian.stag
    const far = Math.hypot(camera.position.x - here.x, camera.position.z - here.z)
    if (far > WAKE) {
      guardian.hide()
      eyrie.group.visible = false
      this.#lonely += dt
      return
    }
    const jumped = this.#was.distanceToSquared(car.position) > LEAP * LEAP
    this.#was.copy(car.position)
    if ((this.#lonely > LONELY || jumped) && !ferry.lift) {
      guardian.greet()
      eyrie.day.greet(car.position)
    }
    this.#lonely = 0
    const step = Math.min(dt, 0.05)
    this.#sight.aim(camera)
    guardian.update(step, far, this.#sight)
    ferry.update(step, ui.settings.reduced)
    eyrie.update(step, car.position, camera, quality.tier, this.#sight, ui.settings.reduced)
  }

  dispose() {
    this.#deaf()
    this.ferry.dispose()
    this.eyrie.dispose()
    this.guardian.dispose()
    this.group.removeFromParent()
  }
}
