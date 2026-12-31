import { Group, Vector3 } from 'three/webgpu'
import { PACE } from '../physics/pace'
import type { Frame, Text } from '../types'
import type { World } from '../world/world'
import plan from '@shared/blast.json'
import { ROLES } from './cast'
import { Field, type Planted } from './field'
import { toneOf } from './fx/ink'
import { Show } from './fx/show'
import { Letters, LETTERS } from './letters'
import { Mishap } from './mishap'
import { CENTRE, FLOOR } from './name'
import { loadModels } from './models'
import { Noise } from './noise'
import { KINDS, type Kind } from './rules'
import { Shoes } from './shoe'
import { Wreck } from './wreck'

export interface DropOptions {
  fuse?: number
  fall?: number
  kind?: Kind
}

const FALLING = 9.81
const FOUND: { text: Text; detail: Text }[] = [
  { text: { en: 'THESE ARE MY YEEZYS.', pt: 'ESSES SÃO MEUS YEEZYS.' }, detail: { en: 'One of them, at least.', pt: 'Pelo menos um deles.' } },
  { text: { en: 'THE OTHER FOOT.', pt: 'O OUTRO PÉ.' }, detail: { en: 'So this is where it went.', pt: 'Então era aqui que ele estava.' } }
]

const planted = (plan.seats as unknown as [Kind, number, number, number, number, number][]).map(([kind, x, y, z, yaw, set]): Planted => ({ kind, x, y, z, yaw, set }))
type Models = Awaited<ReturnType<typeof loadModels>>

const DEBRIS = Object.fromEntries(KINDS.map((kind) => [kind, ROLES[kind].debris.map(toneOf)])) as Record<Kind, [number, number, number][]>

export class Blast {
  readonly group = new Group()
  readonly world: World
  readonly show: Show
  readonly field: Field
  readonly noise: Noise
  readonly letters: Letters | null
  readonly shoes: Shoes
  readonly wreck: Wreck
  readonly mishap: Mishap
  #spot = new Vector3()
  #burn = 0

  static async create(world: World) {
    const { assets } = world.engine.ctx
    const [bombs, glyphs, shoe, pieces] = await Promise.all(['bombs', 'letters', 'yeezy', 'car'].map((name) => loadModels(assets, `blast/${name}.glb`)))
    return new Blast(world, bombs, glyphs, shoe, pieces)
  }

  private constructor(world: World, bombs: Models, glyphs: Models, shoe: Models, pieces: Models) {
    this.world = world
    this.group.name = 'blast'
    const { engine, physics } = world
    this.noise = new Noise(world)
    this.show = new Show(engine, bombs)
    this.field = new Field(physics, bombs, planted, engine.quality.tier, {
      onLight: (_, at) => this.noise.click(at),
      onBurn: (at, burnt) => this.#sizzle(at, burnt),
      onBoom: (index, at, kind) => this.#burst(index, at, kind)
    })
    this.letters = LETTERS
      ? new Letters(physics, glyphs, engine.quality.tier, {
          onDown: (down, total) => this.#toppled(down, total),
          onLand: (at) => this.#landed(at)
        })
      : null
    this.shoes = new Shoes(physics, shoe, engine.quality.tier, {
      onFound: (index, found, total, at) => this.#found(index, found, total, at),
      onBump: (at, force) => this.#squeak(at, force)
    })
    this.wreck = new Wreck(physics, pieces, { onSmoke: (at, share) => this.mishap.smoke(at, share) })
    this.mishap = new Mishap(world, this.show, this.noise, this.wreck, (at, radius, power, source, size) => this.#go(at, radius, power, source, size, null, -1))
    this.group.add(this.field.group, this.shoes.group, this.wreck.group, ...this.show.swarms.map((swarm) => swarm.mesh))
    if (this.letters) this.group.add(this.letters.group)
  }

  get #calm() {
    return this.world.ui.settings.reduced
  }

  #sizzle(at: Vector3, burnt: number) {
    if (this.#burn > 0) return
    this.#burn = this.#calm ? 0.12 : 0.03
    this.show.spark(at.x, at.y, at.z, 0.1 + burnt * 0.08)
  }

  #burst(index: number, at: Vector3, kind: Kind) {
    const { radius, power, size } = ROLES[kind]
    this.#go(at, radius, power, kind, size, kind, index)
  }

  #floor(at: Vector3) {
    const { physics, engine } = this.world
    this.#spot.set(at.x, at.y + 0.3, at.z)
    const hit = physics.raycast(this.#spot, { x: 0, y: -1, z: 0 }, 9, 'solid')
    return hit ? hit.point.y : engine.ground.height(at.x, at.z)
  }

  #go(at: Vector3, radius: number, power: number, source: string, size: number, kind: Kind | null, index: number) {
    if (this.world.spells?.dome?.tame(at, size)) return
    const { physics, engine, rig } = this.world
    const { car, events } = engine.ctx
    const position = at.clone()
    const away = car.position.distanceTo(position)
    const reached = away < radius
    this.show.calm = this.#calm
    this.show.boom(position, { size, floor: this.#floor(position), debris: kind ? DEBRIS[kind] : undefined })
    physics.blast(position, radius, power)
    this.field.spread(position, radius * 0.9, index)
    this.noise.boom(position, size)
    if (!this.#calm) {
      rig.kick(Math.min(0.75, Math.max(0, 1 - away / 46) ** 2 * 0.95 * size))
    }
    events.emit('boom', { position, radius, source, car: reached })
  }

  #toppled(down: number, total: number) {
    const { world } = this
    world.engine.ctx.events.emit('topple', { set: 'name', down, total })
    if (down < total) return
    this.#spot.set(CENTRE.x, FLOOR + 2.8, CENTRE.z)
    world.progress?.confetti(this.#spot, 1)
  }

  #found(index: number, found: number, total: number, at: Vector3) {
    const { events } = this.world.engine.ctx
    let told = false
    const off = events.on('unlock', () => (told = true))
    events.emit('topple', { set: `sneaker ${index}`, down: found, total })
    off()
    if (!told) events.emit('toast', FOUND[index])
    this.show.stars(at.x, at.y + 0.8, at.z, 10, 8, 0.32)
  }

  #squeak(at: Vector3, force: number) {
    if (force < 1.4) return
    const floor = this.world.engine.ground.height(at.x, at.z)
    if (at.y - floor < 1.3) this.show.crown(at.x, floor, at.z, 5, 3 + force, 0.32, this.show.earth())
    this.noise.knock(at, 'soft', Math.min(1.2, 0.4 + force * 0.12), 0.7)
  }

  #landed(at: Vector3) {
    this.show.crown(at.x, FLOOR, at.z, 6, 3.6, 0.36, this.show.earth())
    this.noise.knock(at, 'stone', 0.5, 0.8)
  }

  drop(at: Vector3, { fuse = 1.6, fall = 0, kind = 'bomb' }: DropOptions = {}) {
    this.#spot.copy(at)
    this.#spot.y += fall
    this.field.drop(kind, this.#spot, fuse + (fall > 0 ? Math.sqrt((2 * fall) / FALLING) / PACE : 0))
  }

  explode(at: Vector3, radius = 7, power = 9, source = 'bomb') {
    this.#go(at, radius, power, source, radius / 7, null, -1)
  }

  update(frame: Frame) {
    const { engine } = this.world
    const { camera, car } = engine.ctx
    this.#burn = Math.max(0, this.#burn - frame.dt)
    this.noise.update(frame.dt)
    this.field.update(frame, camera, car.position, car.speed, this.#calm)
    this.letters?.update(frame, camera.position, car.position)
    this.shoes.update(frame, camera.position)
    this.wreck.update(frame)
    this.mishap.update(frame)
    this.show.update(frame)
  }

  dispose() {
    this.field.dispose()
    this.letters?.dispose()
    this.shoes.dispose()
    this.wreck.dispose()
    this.mishap.dispose()
    this.show.dispose()
    this.group.removeFromParent()
  }
}
