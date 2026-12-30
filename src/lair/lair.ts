import * as THREE from 'three/webgpu'
import { rest } from '../core/rest.ts'
import type { StaticSpec } from '../physics/shapes.ts'
import { openCrate, type Cut } from '../sanctuary/crate.ts'
import type { Frame } from '../types.ts'
import { roofOver } from '../weather/shelter.ts'
import { Rock } from '../wings/beasts/rock.ts'
import type { World } from '../world/world.ts'
import { airSkin, createAir, type Air } from './air.ts'
import { raise, stamp, type Bulk } from './bulk.ts'
import { Feats } from './feats.ts'
import { Hum } from './hum.ts'
import { CENTRE, MIDDLE, TURN, inward } from './plan.ts'
import { Boards } from './sign.ts'
import { createDials, denSkin, rockSkin, type Dials } from './skin.ts'
import { Thrill } from './thrill.ts'

const HERE = { x: 0, y: 0, z: 0 }
const EMBER = 0.07
const FADE = 0.5
const BREATH = 1.15
const DEEP = 260
const CLOSE = 240
const INSIDE = 96
const AWAKE = 0.75
const SURFACES: Record<string, StaticSpec['surface']> = { floor: 'snow', flank: 'ice', chute: 'ice', rail: 'ice', legs: 'ice' }

export class Lair {
  readonly group = new THREE.Group()
  readonly dials: Dials
  state: 'far' | 'loading' | 'ready' = 'far'
  solid: 'none' | 'loading' | 'ready' = 'none'
  #world: World
  #bulk: Bulk
  #skin: THREE.Material
  #body: THREE.Mesh
  #ranges: Cut['ranges'] | null = null
  #den: THREE.Mesh | null = null
  #boards: Boards | null = null
  #glow: THREE.Mesh
  #air: Air
  #close = false
  #rock: Rock
  #feats: Feats
  readonly thrill: Thrill
  #hum: Hum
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
    this.#feats = new Feats(world)
    this.thrill = new Thrill(world)
    this.#hum = new Hum(world, this.thrill.slide)
    this.#body = this.#mesh(far, 'skull peak')
    const { group } = this
    group.name = 'lair'
    group.matrixAutoUpdate = false
    group.position.set(CENTRE.x, MIDDLE, CENTRE.z)
    group.rotation.y = TURN
    group.updateMatrix()
    group.add(this.#body)
    this.#air = createAir()
    this.#glow = new THREE.Mesh(this.#air.geometry, airSkin(this.dials))
    this.#glow.geometry.setDrawRange(0, this.#air.eyes)
    this.#glow.name = 'skull peak air'
    this.#glow.matrixAutoUpdate = false
    this.#glow.renderOrder = 6
    group.add(this.#glow)
    roofOver(CENTRE.x, CENTRE.z, TURN, 24, 33, 20, 107)
  }

  get home() {
    return this.#world.wings?.beasts?.breu?.home ?? false
  }

  get snoring() {
    return this.#world.wings?.beasts?.breu?.act === 'guard'
  }

  #mesh({ geometry }: Cut, name: string, skin = this.#skin) {
    geometry.boundingBox = new THREE.Box3(new THREE.Vector3(-105, -86, -105), new THREE.Vector3(105, 84, 85))
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 150)
    const mesh = new THREE.Mesh(geometry, skin)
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
    const { near, den } = crate.meshes
    const [old] = [this.#body.geometry]
    near.geometry.boundingBox = new THREE.Box3(new THREE.Vector3(-111, -86, -105), new THREE.Vector3(140, 84, 147))
    near.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(8, -45, 22), 179)
    this.#body.geometry = near.geometry
    this.#ranges = near.ranges
    old.dispose()
    this.#den = this.#mesh(den, 'skull peak den', denSkin(this.dials))
    this.#den.castShadow = false
    this.#den.geometry.boundingBox = new THREE.Box3(new THREE.Vector3(-26, -38, -29), new THREE.Vector3(26, -8, 28))
    this.#den.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -24, -1), 42)
    await this.#world.engine.warm(this.#den)
    this.#den.visible = false
    this.group.add(this.#den)
    this.#draw(false)
    this.#walls = crate.solids
    this.state = 'ready'
    const { content, engine } = this.#world
    if (!content) return
    this.#boards = await Boards.create(content.texts)
    for (const mesh of this.#boards.meshes) {
      await engine.warm(mesh)
      mesh.visible = false
      this.group.add(mesh)
    }
  }

  #draw(open: boolean) {
    this.#den!.visible = open
    this.#body.geometry.setDrawRange(...this.#ranges![open ? 'open' : 'all'])
  }

  async #harden() {
    const walls = this.#walls!
    this.solid = 'loading'
    for (const [name, list] of Object.entries(walls))
      for (const [i, spec] of list.entries()) {
        const pause = rest()
        if (pause) await pause
        const surface = name === 'floor' && i ? 'stone' : (SURFACES[name] ?? spec.surface)
        this.#rock.add([name === 'rail' ? { ...spec, surface, friction: 0 } : { ...spec, surface }])
      }
    this.#walls = null
    this.solid = 'ready'
  }

  update({ dt, time }: Frame) {
    const { camera, car } = this.#world.engine.ctx
    const [u, v] = inward(camera.position.x, camera.position.z)
    const eye = Math.hypot(u, v)
    this.dials.eye.value.set(u, camera.position.y - MIDDLE, v)
    const far = Math.hypot(car.position.x - CENTRE.x, car.position.z - CENTRE.z)
    const want = this.home ? 1 : 0
    this.#woken += Math.max(-FADE * dt, Math.min(FADE * dt, want - this.#woken))
    const woken = this.#woken * this.#woken * (3 - 2 * this.#woken)
    this.dials.eyes.value = EMBER + (1 - EMBER) * woken * (0.84 + 0.16 * Math.sin(time * BREATH))
    this.dials.lamps.value = AWAKE + (1.2 - AWAKE) * woken
    const open = eye < CLOSE && v > -30 && (v > 16 || Math.abs(u) < 26)
    this.#glow.visible = this.#woken > 0.002 || open
    this.#boards?.show(camera.position.x, camera.position.z)
    if (this.#den && this.#den.visible !== open) this.#draw(open)
    const close = open && !!this.#den && eye < INSIDE
    if (this.#close !== close) {
      this.#close = close
      this.#air.geometry.setDrawRange(0, close ? this.#air.all : this.#air.eyes)
    }
    if (this.#walls && this.solid === 'none' && far < DEEP) void this.#harden()
    if (far < INSIDE) this.#feats.step(dt, car.position)
    this.thrill.step(dt, time)
    this.#hum.step(dt, time * BREATH, this.home && !this.snoring, camera.position, u, v)
    const field = this.#world.wings?.beasts?.realm.field
    if (field && !this.#stamped) {
      this.#stamped = true
      stamp(field, this.#bulk)
    }
  }

  dispose() {
    this.#rock.drop()
    this.thrill.dispose()
    this.#hum.dispose()
    this.group.removeFromParent()
    this.#body.geometry.dispose()
    this.#den?.geometry.dispose()
    this.#boards?.dispose()
    ;(this.#den?.material as THREE.Material | undefined)?.dispose()
    this.#skin.dispose()
    this.#glow.geometry.dispose()
    ;(this.#glow.material as THREE.Material).dispose()
    roofOver(0, 0, 0, 1, 1, 0, -1000)
  }
}
