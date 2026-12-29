import * as THREE from 'three/webgpu'
import { rest } from '../core/rest.ts'
import type { StaticSpec } from '../physics/shapes.ts'
import { openCrate, type Cut } from '../sanctuary/crate.ts'
import type { Frame } from '../types.ts'
import { Rock } from '../wings/beasts/rock.ts'
import type { World } from '../world/world.ts'
import { raise, stamp, type Bulk } from './bulk.ts'
import { CENTRE, MIDDLE, TURN } from './plan.ts'
import { createDials, rockSkin, type Dials } from './skin.ts'

const HERE = { x: 0, y: 0, z: 0 }
const EMBER = 0.07
const FADE = 0.5
const BREATH = 1.15
const DEEP = 260
const CLOSE = 240
const SURFACES: Record<string, StaticSpec['surface']> = { floor: 'snow', flank: 'ice' }

export class Lair {
  readonly group = new THREE.Group()
  readonly dials: Dials
  state: 'far' | 'loading' | 'ready' = 'far'
  solid: 'none' | 'loading' | 'ready' = 'none'
  #world: World
  #bulk: Bulk
  #skin: THREE.Material
  #body: THREE.Mesh
  #cave: THREE.Mesh | null = null
  #rock: Rock
  #walls: Record<string, StaticSpec[]> | null = null
  #woken = 0
  #stamped = false

  static async create(world: World): Promise<Lair> {
    const { assets } = world.engine.ctx
    const crate = await openCrate(await assets.binary('lair/far.bin'), HERE)
    assets.forget('lair/far.bin')
    return new Lair(world, crate.meshes.far, crate.meta as unknown as Bulk)
  }

  private constructor(world: World, far: Cut, bulk: Bulk) {
    this.#world = world
    this.#bulk = bulk
    raise(bulk)
    this.dials = createDials()
    this.#skin = rockSkin(this.dials)
    this.#rock = new Rock(world.physics)
    this.#body = this.#mesh(far, 'skull peak')
    const { group } = this
    group.name = 'lair'
    group.matrixAutoUpdate = false
    group.position.set(CENTRE.x, MIDDLE, CENTRE.z)
    group.rotation.y = TURN
    group.updateMatrix()
    group.add(this.#body)
  }

  get home() {
    const breu = this.#world.wings?.beasts?.breu as { home?: boolean } | undefined
    return breu?.home === true
  }

  #mesh({ geometry }: Cut, name: string) {
    geometry.boundingBox = new THREE.Box3(new THREE.Vector3(-105, -86, -105), new THREE.Vector3(105, 84, 85))
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 150)
    const mesh = new THREE.Mesh(geometry, this.#skin)
    mesh.name = name
    mesh.matrixAutoUpdate = false
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }

  async open() {
    if (this.state !== 'far') return
    this.state = 'loading'
    const { assets } = this.#world.engine.ctx
    const crate = await openCrate(await assets.binary('lair/near.bin'), CENTRE)
    assets.forget('lair/near.bin')
    const { near, cave } = crate.meshes
    const [old] = [this.#body.geometry]
    near.geometry.boundingBox = old.boundingBox
    near.geometry.boundingSphere = old.boundingSphere
    this.#body.geometry = near.geometry
    old.dispose()
    this.#cave = this.#mesh(cave, 'skull peak cave')
    await this.#world.engine.warm(this.#cave)
    this.#cave.visible = false
    this.group.add(this.#cave)
    this.#walls = crate.solids
    this.state = 'ready'
  }

  async #harden() {
    const walls = this.#walls!
    this.solid = 'loading'
    for (const [name, list] of Object.entries(walls))
      for (const [i, spec] of list.entries()) {
        const pause = rest()
        if (pause) await pause
        const surface = name === 'floor' && i ? 'stone' : (SURFACES[name] ?? spec.surface)
        this.#rock.add([{ ...spec, surface }])
      }
    this.#walls = null
    this.solid = 'ready'
  }

  update({ dt, time }: Frame) {
    const { camera, car } = this.#world.engine.ctx
    const eye = Math.hypot(camera.position.x - CENTRE.x, camera.position.z - CENTRE.z)
    const far = Math.hypot(car.position.x - CENTRE.x, car.position.z - CENTRE.z)
    const want = this.home ? 1 : 0
    this.#woken += Math.max(-FADE * dt, Math.min(FADE * dt, want - this.#woken))
    const woken = this.#woken * this.#woken * (3 - 2 * this.#woken)
    this.dials.eyes.value = EMBER + (1 - EMBER) * woken * (0.84 + 0.16 * Math.sin(time * BREATH))
    this.dials.lamps.value = 0.75 + 0.45 * woken
    if (this.#cave) this.#cave.visible = eye < CLOSE
    if (this.#walls && this.solid === 'none' && far < DEEP) void this.#harden()
    const field = this.#world.wings?.beasts?.realm.field
    if (field && !this.#stamped) {
      this.#stamped = true
      stamp(field, this.#bulk)
    }
  }

  dispose() {
    this.#rock.drop()
    this.group.removeFromParent()
    this.#body.geometry.dispose()
    this.#cave?.geometry.dispose()
    this.#skin.dispose()
  }
}
