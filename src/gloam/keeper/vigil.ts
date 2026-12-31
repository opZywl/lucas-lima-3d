import { Group, type Texture } from 'three/webgpu'
import { Sight } from '../../core/sight.ts'
import { TAU, clamp, damp, ease } from '../../wings/math.ts'
import type { World } from '../../world/world.ts'
import { Vapour } from '../draw/vapour.ts'
import type { Forest } from '../forest.ts'
import type { Troupe } from '../pack.ts'
import type { Guest } from '../wolf/wolf.ts'
import { Cape } from './cape.ts'
import { Keeper, type Home, type Props } from './keeper.ts'
import { Lens } from './lens.ts'
import { Prints } from './prints.ts'
import { Shroud } from './shroud.ts'
import { cloaking } from './veil.ts'
import { Words } from './words.ts'

const SHARP = { low: 9, medium: 13, high: 19, ultra: 30 } as const
const SHOWN = 150
const POOLED = 70
const FILM = 22
const MOTES = 30
const SIZE = 8
const TALL = 1.86
const RATE = 17

export interface Hands extends Pick<Props, 'sound' | 'stars' | 'met'> {
  survey(x: number, y: number, z: number, high: number, aside: number, still: boolean): void
}

export class Vigil {
  readonly group = new Group()
  readonly keeper: Keeper
  readonly shroud: Shroud
  readonly cape: Cape
  readonly prints: Prints
  readonly words: Words
  readonly lens: Lens
  readonly vapour = new Vapour(MOTES + 3, 'lamplight')
  readonly cloaking = cloaking()
  readonly #world: World
  readonly #forest: Forest
  readonly #guest: Guest
  readonly #hands: Hands
  readonly #random: () => number
  readonly #sight = new Sight()
  readonly #motes = new Float32Array(MOTES * SIZE)
  readonly #off: () => void
  #next = 0
  #due = 0
  #time = 0
  #sharp = true
  #seated = false
  #side: 1 | -1 = 1
  #glance = 0

  constructor(world: World, { cast, hide }: NonNullable<Troupe['keeper']>, forest: Forest, home: Home, cloak: Texture, guest: Guest, hands: Hands, random: () => number) {
    this.#world = world
    this.#forest = forest
    this.#guest = guest
    this.#hands = hands
    this.#random = random
    const { ctx } = world.engine
    const ground = (x: number, z: number) => ctx.ground.height(x, z)
    const prints = (this.prints = new Prints(ground))
    const words = (this.words = new Words(world.ui.locale.lang))
    this.keeper = new Keeper(cast, forest, ground, home, guest, {
      sound: hands.sound,
      stars: hands.stars,
      met: hands.met,
      say: (text) => words.say(text),
      print: (x, z, yaw, side) => prints.stamp(x, z, yaw, side)
    }, random)
    this.shroud = new Shroud(cast, hide, this.keeper.person.bones, cloak, this.cloaking)
    this.cape = new Cape(cloak, this.cloaking)
    this.lens = new Lens(world)
    this.group.name = 'gloam keeper'
    this.group.add(this.shroud.mesh, this.cape.mesh, prints.mesh, this.vapour.mesh, words.mesh)
    this.#off = ctx.events.on('language', ({ lang }) => words.tell(lang))
    const { person, drape } = this.keeper
    person.step(1 / 60)
    drape.step(1 / 60, person)
    this.#wear()
  }

  honk() {
    this.keeper.honk()
  }

  step(dt: number, unseen: boolean) {
    this.keeper.step(dt, unseen)
    if (this.keeper.awake || this.lens.on) this.#film(dt)
  }

  #film(dt: number) {
    const { keeper } = this
    const guest = this.#guest
    const { person } = keeper
    const { rig } = this.#world
    if (this.lens.step(dt, keeper, guest) || !keeper.met || !guest.here || (!this.lens.blind && (rig.view === 'chase' || rig.view === 'close'))) return
    const far = Math.hypot(person.x - guest.x, person.z - guest.z)
    if (far > FILM || far < 0.8) return
    const still = guest.still > 0.3 || (this.#seated && guest.speed < 2.4)
    this.#seated = still
    if (!still) return
    if ((this.#glance -= dt) < 0) {
      this.#glance = 0.6
      this.#side = this.#forest.stage.flank(guest, person.x, person.y + 1.2, person.z, this.#side)
    }
    this.#hands.survey(person.x, person.y + 1.45, person.z, -0.2, this.#side * 0.85, true)
  }

  #mote(dt: number) {
    const { keeper } = this
    const { deed, veil, age, person } = keeper
    const live = (deed === 'open' || deed === 'close' || deed === 'land') && veil > 0.02 && veil < 0.98
    const motes = this.#motes
    const random = this.#random
    this.#due = live ? this.#due + dt * RATE : 0
    while (this.#due > 1) {
      this.#due--
      const o = (this.#next++ % MOTES) * SIZE
      const a = random() * TAU
      const r = 0.4 + random() * 0.16
      const s = deed === 'close' ? -1 : 1
      motes[o] = person.x + Math.cos(a) * r
      motes[o + 1] = person.y + clamp(1 - veil, 0.05, 1) * TALL
      motes[o + 2] = person.z + Math.sin(a) * r
      motes[o + 3] = -Math.sin(a) * 0.9 * s + Math.cos(a) * 0.35
      motes[o + 4] = 0.25 + random() * 0.6
      motes[o + 5] = Math.cos(a) * 0.9 * s + Math.sin(a) * 0.35
      motes[o + 6] = 0
      motes[o + 7] = 0.8 + random() * 0.9 + (age > 0 ? 0 : 1)
    }
    const slow = Math.exp(-1.5 * dt)
    for (let i = 0; i < MOTES; i++) {
      const o = i * SIZE
      if (motes[o + 7] <= 0) continue
      motes[o + 6] += dt
      if (motes[o + 6] > motes[o + 7]) {
        motes[o + 7] = 0
        continue
      }
      for (let k = 0; k < 3; k++) {
        motes[o + k] += motes[o + 3 + k] * dt
        motes[o + 3 + k] *= slow
      }
      motes[o + 4] += 0.35 * dt
    }
  }

  show(dt: number) {
    const { keeper, shroud, cape, prints, words, group, cloaking } = this
    const { person, awake, gone, veil, glow } = keeper
    const { camera, quality } = this.#world.engine.ctx
    const eye = camera.position
    const far = Math.hypot(eye.x - person.x, eye.z - person.z)
    if (!awake || far > SHOWN) {
      group.visible = false
      return
    }
    group.visible = true
    this.#time += dt
    this.#sight.aim(camera)
    const calm = this.#world.ui.settings.reduced
    const power = glow * (calm ? 0.96 : 0.93 + 0.05 * Math.sin(this.#time * 8.3) * Math.sin(this.#time * 3.1) + 0.02 * Math.sin(this.#time * 19))
    const guest = this.#guest
    const near = Math.hypot(guest.x - person.x, guest.z - person.z)
    const rim = (1 - ease(9, 21, near)) * glow
    const edge = SHARP[quality.tier]
    this.#sharp = far < (this.#sharp ? edge * 1.12 : edge)
    cloaking.veil.value = veil
    cloaking.rim.value = rim
    cloaking.power.value = power
    cloaking.lamp.value.set(person.lamp.x, person.lamp.y, person.lamp.z)
    cloaking.root.value.set(person.x, person.y + 1, person.z)
    const { mid } = keeper.drape
    const seen = gone ? this.#sight.sees(mid.x, mid.y, mid.z, 2.5) : this.#sight.sees(person.x, person.y + 1, person.z, 3.5)
    const shape = veil < 0.995 || rim > 0.02
    shroud.mesh.visible = seen && !gone && (glow > 0.03 || veil < 0.995)
    cape.mesh.visible = seen && (gone ? veil < 0.995 : shape)
    if (seen) {
      shroud.eyes.value = 0.25 + power * 1.15
      shroud.level(this.#sharp ? 0 : 1)
      cape.level(this.#sharp ? 0 : 1)
      shroud.mesh.castShadow = cape.mesh.castShadow = veil < 0.6
      this.#wear()
    }
    prints.step(dt)
    prints.pool(person.lamp.x, person.lamp.z, far < POOLED ? power : 0)
    prints.mesh.visible = power > 0.01 || prints.busy
    this.#mote(dt)
    this.#draw(power, eye.x, eye.y, eye.z)
    words.step(dt, person.x, person.y + 2 - person.own.at[2] * 0.2, person.z, camera)
  }

  #draw(power: number, ex: number, ey: number, ez: number) {
    const { vapour, keeper } = this
    const { lamp } = keeper.person
    const motes = this.#motes
    vapour.begin()
    if (power > 0.01) {
      const far = Math.hypot(lamp.x - ex, lamp.y - ey, lamp.z - ez)
      const wide = 0.5 + clamp(far - 8, 0, 60) * 0.012
      vapour.glow(lamp.x, lamp.y, lamp.z, wide, lamp.x, lamp.y, lamp.z, wide, 0.62 * power, 0.33 * power, 0.12 * power)
      vapour.glow(lamp.x, lamp.y, lamp.z, 0.17, lamp.x, lamp.y, lamp.z, 0.17, 0.9 * power, 0.6 * power, 0.28 * power)
    }
    for (let i = 0; i < MOTES; i++) {
      const o = i * SIZE
      if (motes[o + 7] <= 0) continue
      const t = motes[o + 6] / motes[o + 7]
      const k = Math.sin(Math.PI * Math.sqrt(t)) * 1.25
      const size = 0.028 + 0.022 * ((i * 7) % 5) * 0.25
      const gold = i % 3 === 0
      vapour.glow(motes[o], motes[o + 1], motes[o + 2], size * 2, motes[o], motes[o + 1], motes[o + 2], size * 2, (gold ? 1 : 0.45) * k, (gold ? 0.76 : 1) * k, (gold ? 0.35 : 0.8) * k)
    }
    vapour.end()
  }

  #wear() {
    const { shroud, cape, keeper } = this
    const { person, drape } = keeper
    if (!keeper.gone) shroud.wear(person.x, person.y, person.z, person.yaw)
    drape.write(cape.data, person.x, person.y, person.z)
    cape.wear(person.x, person.y, person.z)
  }

  dispose() {
    this.#off()
    this.lens.stop(true)
    this.shroud.dispose()
    this.cape.dispose()
    this.prints.dispose()
    this.vapour.dispose()
    this.words.dispose()
    this.group.removeFromParent()
  }
}
