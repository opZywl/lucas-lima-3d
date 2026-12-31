import { Group } from 'three/webgpu'
import type { MagicName } from '../../audio/magic.ts'
import { Sight } from '../../core/sight.ts'
import { damp, ease } from '../../wings/math.ts'
import type { World } from '../../world/world.ts'
import { Pelt } from '../draw/pelt.ts'
import { Vapour } from '../draw/vapour.ts'
import type { Forest } from '../forest.ts'
import type { Troupe } from '../pack.ts'
import { Mist } from './mist.ts'
import { Wolf, type Guest } from './wolf.ts'

const PUFFS = { low: 26, medium: 40, high: 58, ultra: 76 } as const
const SHARP = { low: 16, medium: 26, high: 38, ultra: 54 } as const
const NEAR = -90
const STEPS = 4

export class Prowl {
  readonly group = new Group()
  readonly wolf: Wolf
  readonly mist: Mist
  readonly vapour: Vapour
  readonly pelt: Pelt
  readonly guest: Guest = { x: 0, y: 0, z: 0, speed: 0, still: 0, hush: 99, here: false, fx: 0, fz: -1, s: 0, off: 0, along: 1, depth: -999, lens: { x: 0, y: 0, z: 0 } }
  readonly #world: World
  readonly #forest: Forest
  readonly #sight = new Sight()
  readonly #way = { x: 0, z: 0, yaw: 0 }
  readonly #scene = { x: 0, y: 0, z: 0 }
  #turn = 0
  #sharp = true
  #shine = 0.8

  constructor(world: World, { cast, hide }: NonNullable<Troupe['wolf']>, forest: Forest, sound: (name: MagicName, x: number, y: number, z: number, volume?: number, rate?: number) => void, random: () => number) {
    this.#world = world
    this.#forest = forest
    const { ctx } = world.engine
    const { tier } = ctx.quality
    const ground = (x: number, z: number) => ctx.ground.height(x, z)
    const mist = (this.mist = new Mist(PUFFS[tier]))
    this.vapour = new Vapour(Mist.room(PUFFS[tier]), 'mist')
    this.wolf = new Wolf(cast, forest, ground, {
      sound,
      smoke: (...args) => mist.smoke(...args),
      breath: (...args) => mist.breath(...args),
      dust: (x, y, z, size) => mist.dust(x, y, z, size),
      heed: (x, y, z) => this.#heed(x, y, z)
    }, random)
    this.pelt = new Pelt('wolf', cast, hide, this.wolf.quad.bones)
    this.group.name = 'gloam wolf'
    this.group.add(this.pelt.mesh, this.vapour.mesh)
    this.wolf.quad.trunk(1 / 60)
    this.wolf.quad.bones.solve()
    this.#wear()
  }

  #heed(x: number, y: number, z: number) {
    this.#scene.x = x
    this.#scene.y = y
    this.#scene.z = z
    this.#world.rig.heed(this.#scene)
  }

  honk() {
    this.guest.hush = 0
    this.wolf.honk(this.guest)
  }

  sense(dt: number, wrecked: boolean) {
    const { guest } = this
    const { camera, car } = this.#world.engine.ctx
    const { position, velocity, forward } = car
    const { road } = this.#forest
    guest.lens.x = camera.position.x
    guest.lens.y = camera.position.y
    guest.lens.z = camera.position.z
    guest.x = position.x
    guest.y = position.y
    guest.z = position.z
    guest.speed = Math.hypot(velocity.x, velocity.z)
    guest.still = guest.speed < 0.6 ? guest.still + dt : 0
    guest.hush += dt
    if (this.#turn++ % STEPS === 0) {
      guest.depth = this.#forest.inside(position.x, position.z)
      if (guest.depth > NEAR) {
        const near = road.near(position.x, position.z)
        guest.s = near.s
        guest.off = near.off
      }
    }
    guest.here = guest.depth > NEAR && !wrecked
    const flat = Math.hypot(forward.x, forward.z) || 1
    guest.fx = forward.x / flat
    guest.fz = forward.z / flat
    if (guest.here) {
      road.at(guest.s, this.#way)
      const ahead = guest.speed > 1.5 ? -Math.sin(this.#way.yaw) * velocity.x - Math.cos(this.#way.yaw) * velocity.z : -Math.sin(this.#way.yaw) * guest.fx - Math.cos(this.#way.yaw) * guest.fz
      if (Math.abs(ahead) > 0.4) guest.along = ahead > 0 ? 1 : -1
    }
  }

  step(dt: number) {
    const { guest, wolf, mist } = this
    if (!guest.here && !wolf.here && !mist.busy) return false
    wolf.step(dt, guest)
    mist.step(dt, wolf)
    return true
  }

  show(dt: number, on: boolean) {
    const { wolf, pelt, vapour, mist } = this
    const { quad } = wolf
    if (!on || (!wolf.here && !mist.busy)) {
      this.group.visible = false
      return
    }
    this.group.visible = true
    const { camera, car, quality } = this.#world.engine.ctx
    this.#sight.aim(camera)
    const eye = camera.position
    const far = Math.hypot(eye.x - quad.x, eye.z - quad.z)
    const edge = SHARP[quality.tier]
    this.#sharp = far < (this.#sharp ? edge * 1.12 : edge)
    const dx = quad.x - car.position.x
    const dz = quad.z - car.position.z
    const d = Math.hypot(dx, dz) || 1
    const beam = Math.max(0, (dx * car.forward.x + dz * car.forward.z) / d - 0.75) / 0.25
    this.#shine += (0.95 + beam * Math.max(0, 1 - d / 80) * 1.1 - this.#shine) * damp(5, dt)
    const seen = wolf.here && wolf.veil < 0.995 && this.#sight.sees(quad.x, quad.y + 1.8, quad.z, 5)
    pelt.mesh.visible = seen
    if (seen) {
      pelt.level(this.#sharp ? 0 : 1)
      pelt.eyes.value = this.#shine
      pelt.heat.value = wolf.heat
      pelt.veil.value = wolf.veil
      pelt.moon.value = ease(13, 42, far)
      pelt.mesh.castShadow = wolf.veil < 0.5
      this.#wear()
    }
    mist.draw(vapour, wolf, eye)
  }

  #wear() {
    const { x, y, z, yaw } = this.wolf.quad
    this.pelt.wear(x, y, z, yaw)
  }

  dispose() {
    this.pelt.dispose()
    this.vapour.dispose()
    this.group.removeFromParent()
  }
}
