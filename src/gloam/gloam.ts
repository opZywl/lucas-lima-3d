import { Group } from 'three/webgpu'
import { magic, type MagicName } from '../audio/magic.ts'
import { Sight } from '../core/sight.ts'
import type { Frame } from '../types.ts'
import { toneOf } from '../blast/fx/ink.ts'
import { damp, seeded } from '../wings/math.ts'
import type { World } from '../world/world.ts'
import { Air } from './air.ts'
import { denOf, type Pack } from './den.ts'
import { Dog, type Visitor } from './dog/dog.ts'
import { Breeze } from './draw/breeze.ts'
import { Skin } from './draw/hide.ts'
import { Links } from './draw/links.ts'
import { openTroupe, type Troupe } from './pack.ts'
import { Shove, space } from './shove.ts'
import { Solid } from './solid.ts'

const LEAVES = { low: 18, medium: 30, high: 44, ultra: 56 } as const
const AWAKE = 230
const SHOWN = 175
const SHARP = { low: 20, medium: 30, high: 42, ultra: 60 } as const
const DUST = toneOf('#6a5a8c')
const PUSH = { R: 2.6, M: 2, L: 4.6 } as const
const TAGS = ['R', 'M', 'L'] as const

export class Gloam {
  readonly group = new Group()
  readonly dog: Dog
  readonly air: Air
  readonly shove = new Shove()
  readonly #world: World
  readonly #skin: Skin
  readonly #links: Links
  readonly #breeze: Breeze
  readonly #solid: Solid
  readonly #sight = new Sight()
  readonly #visitor: Visitor = { x: 0, y: 0, z: 0, speed: 0, still: 0, hush: 99, here: false }
  readonly #spot = { x: 0, y: 0, z: 0 }
  readonly #off: (() => void)[] = []
  #awake = false
  #shine = 0
  #sharp = true

  private constructor(world: World, troupe: Troupe) {
    this.#world = world
    const { engine, physics } = world
    const { ctx, layout } = engine
    const { tier } = ctx.quality
    const ground = (x: number, z: number) => ctx.ground.height(x, z)
    const random = seeded(Math.floor(Math.random() * 2 ** 31))
    const pad = layout.pads.find(({ name }) => name === 'den') ?? { x: 223, z: -176, radius: 16, y: 41.6 }
    const den = denOf(world.regions.data.get('arcano') as unknown as Pack | undefined, pad, ground)
    this.air = new Air(LEAVES[tier], den.center, den.room, ground, random)
    this.dog = new Dog(troupe.dog!.cast, den, {
      sound: (name, x, y, z, volume, rate) => this.#sound(name, x, y, z, volume, rate),
      ring: (tag, x, y, z, dx, dy, dz, power) => {
        this.air.ring(TAGS.indexOf(tag), x, y, z, dx, dy, dz, power)
        const { position } = ctx.camera
        const far = Math.hypot(position.x - x, position.z - z)
        if (far < 60) world.rig.kick((1 - far / 60) * 0.2 * power)
      },
      gust: (x, y, z, power) => this.air.gust(x, y, z, power),
      dust: (x, y, z, size) => world.blast?.show.puff(x, y + 0.2, z, size, { vy: 0.7, life: 0.7, tone: DUST }),
      stars: (x, y, z, count) => world.blast?.show.stars(x, y, z, count, 3.2, 0.24)
    }, random)
    this.#skin = new Skin('dog', troupe.dog!.cast, troupe.dog!.hide, this.dog.quad.bones, { rim: 0.12 })
    this.#links = new Links(this.dog.chain)
    this.#breeze = new Breeze(this.air, { x: pad.x, y: pad.y, z: pad.z }, den.room)
    this.#solid = new Solid(physics, [{ box: [1.35, 1.05, 2.1] }, { ball: 1.75 }, { box: [0.55, 0.8, 0.6] }, { box: [0.55, 0.8, 0.6] }, { box: [0.5, 0.8, 0.6] }, { box: [0.5, 0.8, 0.6] }])
    this.group.name = 'gloam'
    this.group.add(this.#skin.mesh, this.#links.mesh, this.#breeze.group)
    this.#off.push(ctx.events.on('horn', () => this.#honk()))
    this.#show()
  }

  static async create(world: World) {
    return new Gloam(world, await openTroupe(world.engine.ctx.assets))
  }

  #sound(name: MagicName, x: number, y: number, z: number, volume = 1, rate = 1) {
    this.#spot.x = x
    this.#spot.y = y
    this.#spot.z = z
    magic.play(name, { position: this.#spot, volume, rate })
  }

  #honk() {
    this.#visitor.hush = 0
    if (this.#awake) this.dog.honk(this.#visitor)
  }

  update({ dt }: Frame) {
    const { engine, paused, vehicle } = this.#world
    const { car, camera } = engine.ctx
    const { center } = this.dog.den
    const { position, velocity } = car
    const near = Math.hypot(position.x - center.x, position.z - center.z)
    const eye = Math.hypot(camera.position.x - center.x, camera.position.z - center.z)
    const awake = Math.min(near, eye) < AWAKE
    if (awake !== this.#awake) {
      this.#awake = awake
      this.group.visible = awake
      if (!awake) this.#solid.set(false)
    }
    if (!awake || paused) return
    const visitor = this.#visitor
    visitor.x = position.x
    visitor.y = position.y
    visitor.z = position.z
    visitor.speed = Math.hypot(velocity.x, velocity.z)
    visitor.still = visitor.speed < 0.6 ? visitor.still + dt : 0
    visitor.hush += dt
    visitor.here = near < 120 && !vehicle.wrecked
    this.dog.step(dt, visitor)
    const struck = this.air.step(dt, position.x, position.y + 0.6, position.z)
    if (struck && visitor.here) {
      const far = Math.hypot(position.x - struck.x, position.z - struck.z)
      const wish = PUSH[TAGS[struck.tag]] * Math.max(0.35, 1 - far / 40)
      const long = Math.hypot(struck.dx, struck.dz) || 1
      const dx = struck.dx / long
      const dz = struck.dz / long
      this.shove.push(dx, dz, Math.min(wish, space((x, z) => engine.ctx.ground.height(x, z), position.x, position.z, dx, dz, wish)))
    }
    this.shove.step(dt, vehicle.body)
    this.#bump(near)
    if (eye < SHOWN) this.#show(dt, eye)
  }

  #bump(near: number) {
    const { quad } = this.dog
    const solid = this.#solid
    solid.set(near < 45)
    if (near >= 45) return
    const { bones, gait } = quad
    const { spots } = solid
    const { p } = bones
    const chest = quad.torso * 3
    spots[0] = p[chest] * 0.6 + p[0] * 0.4
    spots[1] = p[chest + 1] * 0.6 + p[1] * 0.4
    spots[2] = p[chest + 2] * 0.6 + p[2] * 0.4
    const head = this.dog.heads.M.bone * 3
    spots[3] = p[head]
    spots[4] = Math.max(1.75, p[head + 1] - 0.6)
    spots[5] = p[head + 2] - 0.4
    const c = Math.cos(quad.yaw)
    const s = Math.sin(quad.yaw)
    for (let i = 0; i < 4; i++) {
      const dx = gait.x[i] - quad.x
      const dz = gait.z[i] - quad.z
      spots[6 + i * 3] = dx * c - dz * s
      spots[7 + i * 3] = 0.8
      spots[8 + i * 3] = dx * s + dz * c
    }
    solid.move(quad.x, quad.y, quad.z, quad.yaw)
  }

  #show(dt = 0, eye = 0) {
    const { dog } = this
    const { camera, car, quality } = this.#world.engine.ctx
    const { quad } = dog
    if (dt) {
      this.#sight.aim(camera)
      const far = Math.hypot(camera.position.x - quad.x, camera.position.z - quad.z)
      const edge = SHARP[quality.tier]
      this.#sharp = far < (this.#sharp ? edge * 1.12 : edge)
      this.#skin.level(this.#sharp ? 0 : 1)
      const dx = quad.x - car.position.x
      const dz = quad.z - car.position.z
      const d = Math.hypot(dx, dz) || 1
      const beam = Math.max(0, (dx * car.forward.x + dz * car.forward.z) / d - 0.78) / 0.22
      const shine = 0.75 + beam * Math.max(0, 1 - d / 70) * 1.5
      this.#shine += (shine - this.#shine) * damp(5, dt)
    } else this.#shine = 0.75
    if (dt && !this.#sight.sees(quad.x, quad.y + 2.5, quad.z, 24)) return
    this.#skin.eyes.value = this.#shine
    this.#skin.heat.value = 0.75 + 0.2 * Math.sin(dog.age * 1.3) + dog.heat * 2.4
    this.#skin.wear(quad.x, quad.y, quad.z, quad.yaw)
    this.#links.follow()
    this.#breeze.follow()
    this.#links.mesh.visible = eye < 90
  }

  dispose() {
    for (const off of this.#off) off()
    this.#skin.dispose()
    this.#links.dispose()
    this.#breeze.dispose()
    this.#solid.dispose()
    this.group.removeFromParent()
  }
}
