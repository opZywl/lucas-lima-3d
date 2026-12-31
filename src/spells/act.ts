import { magic } from '../audio/magic.ts'
import { clamp, damp } from '../happenings/ease.ts'
import { shell, type Shape3 } from '../happenings/rules/shells.ts'
import type { Sparks } from '../happenings/sparks.ts'
import { BEAM, HALO, POOL, type Glow } from '../hunt/draw/glow.ts'
import type { World } from '../world/world.ts'
import { BOOK, HOPS, type SpellId } from './book.ts'
import type { Card } from './card.ts'
import type { Ghosts } from './draw/ghosts.ts'
import { hueAt, tint, type Tint } from './draw/tones.ts'
import type { Burn, Trail } from './draw/trail.ts'
import type { Stem } from './draw/wood.ts'
import type { Dye } from './dye.ts'
import type { Charm } from './rules/charm.ts'
import { Feather } from './rules/feather.ts'
import { Float } from './rules/float.ts'
import { Jump } from './rules/jump.ts'

const CREAM = tint('#fff0c8')
const GOLD = tint('#ffd24a')
const PALE: Tint = [1, 0.97, 0.9]
const LOW = 0.55
const HOOP: Shape3 = Array.from({ length: 30 }, (_, i) => [Math.cos((i / 30) * Math.PI * 2), i % 2 ? 0.2 : 0.55, Math.sin((i / 30) * Math.PI * 2)] as const)
const BALL = shell('globe', 26)
const STAR: Shape3 = shell('star', 60).map(([x, y]) => [x, 0.16, -y] as const)
const TONES = Object.fromEntries((Object.keys(BOOK) as SpellId[]).map((id) => [id, tint(BOOK[id].tone)])) as Record<SpellId, Tint>

export class Act {
  readonly tone: Tint = [1, 1, 1]
  #world: World
  #charm: Charm
  #aura: Stem
  #trail: Trail
  #ghosts: Ghosts
  #dye: Dye
  #card: Card
  #sparks: Sparks
  #id: SpellId | null = null
  #age = 0
  #swell = 0
  #next = 0
  #drum = 0
  #rolled = 0
  #flying = false
  #sunk = false
  #shown = 3
  #burn: Burn = { tone: [1, 1, 1], flame: 0, wide: 0.24, life: 2.6, glitter: 0 }
  #floorAt = (x: number, y: number, z: number) => this.#charm.footing.floor(x, y, z)
  #meet = (at: { x: number; y: number; z: number }) => {
    this.#burst(at.x, at.y, at.z, BALL, 3.4, 0.7, 0.3, TONES.clone)
    this.show?.stars(at.x, at.y, at.z, 6, 4.2, 0.24)
    this.#world.audio.play('soft', { position: at, volume: 0.9, rate: 1.5 })
  }
  #merge = () => this.#pop()

  constructor(world: World, charm: Charm, aura: Stem, trail: Trail, ghosts: Ghosts, dye: Dye, card: Card, sparks: Sparks) {
    this.#world = world
    this.#charm = charm
    this.#aura = aura
    this.#trail = trail
    this.#ghosts = ghosts
    this.#dye = dye
    this.#card = card
    this.#sparks = sparks
  }

  #burst(x: number, y: number, z: number, shape: Shape3, reach: number, life: number, size: number, tone: Tint) {
    this.#sparks.burst(x, y, z, shape, { reach, life, size, colors: [tone, PALE, tone] })
  }

  get show() {
    return this.#world.blast?.show ?? null
  }

  get #car() {
    return this.#world.engine.ctx.car
  }

  begin(id: SpellId) {
    const { x, y, z } = this.#car.position
    this.#id = id
    this.#age = this.#next = 0
    this.#flying = this.#sunk = false
    this.#shown = 3
    this.#swell = 0.2
    this.#wear(TONES[id])
    this.show?.ring(x, y - LOW, z, 6.5, 0.6, this.tone)
    this.#burst(x, y - 0.2, z, HOOP, 4.6, 0.8, 0.3, TONES[id])
    this.#world.rig.kick(0.3)
    this.#card.show(BOOK[id].code, BOOK[id].hint)
    if (id === 'clone') this.#ghosts.open(this.#car)
    else this.#ghosts.close()
    if (id === 'hue') this.#dye.open()
    else this.#dye.close()
  }

  #wear([r, g, b]: Tint) {
    this.tone[0] = r
    this.tone[1] = g
    this.tone[2] = b
  }

  end(id: SpellId) {
    if (this.#id === id) this.#id = null
    this.#card.hide()
    this.#dye.close()
    if (id === 'clone') return this.#ghosts.close()
    const { x, y, z } = this.#car.position
    this.show?.ring(x, y - LOW, z, 4, 0.5, this.tone)
    magic.play('pop', { position: this.#car.position, volume: 0.6 })
  }

  halt() {
    this.#id = null
    this.#card.hide()
    this.#dye.close()
    this.#ghosts.drop()
    this.#swell = 0
  }

  #pop() {
    const { x, y, z } = this.#car.position
    this.show?.ring(x, y - LOW, z, 5, 0.45, TONES.clone)
    this.#burst(x, y + 0.3, z, BALL, 4.4, 0.7, 0.32, TONES.clone)
    magic.play('pop', { position: this.#car.position, volume: 1 })
  }

  landed(last: boolean) {
    const { x, y, z } = this.#car.position
    const { show } = this
    show?.stars(x, y + 0.3, z, last ? 26 : 18, 8.6, 0.4)
    this.show?.ring(x, y - LOW, z, last ? 6.4 : 5, 0.55, GOLD)
    show?.crown(x, y - LOW, z, 7, 7, 0.34, CREAM)
    this.#burst(x, y - 0.35, z, STAR, last ? 11 : 8, 1, 0.42, GOLD)
    const { audio, rig } = this.#world
    audio.play('thump', { volume: 0.9 })
    audio.play(last ? 'gift' : 'collect', { volume: 0.7 })
    rig.kick(last ? 1 : 0.75)
  }

  #roll(dt: number, rule: Jump) {
    const aloft = rule.aloft && this.#car.airborne
    if (!aloft) {
      this.#rolled = 0
      this.#drum = 0
      return
    }
    this.#rolled += dt
    this.#drum -= dt
    if (this.#drum > 0) return
    this.#drum += Math.max(0.046, 0.09 - this.#rolled * 0.05)
    this.#world.audio.play('wood', { volume: Math.min(0.75, 0.16 + this.#rolled * 0.7), rate: 1.42 + 0.14 * Math.random() })
  }

  #every(dt: number, gap: number) {
    this.#next -= dt
    if (this.#next > 0) return false
    this.#next = gap
    return true
  }

  #live(id: SpellId, dt: number) {
    const { show } = this
    const car = this.#car
    const { x, y, z } = car.position
    const { rule } = this.#charm
    const pace = Math.abs(car.speed)
    if (id === 'hue') this.#wear(hueAt(this.#dye.turn, this.#burn.tone))
    if (rule instanceof Jump) {
      this.#roll(dt, rule)
      if (rule.left !== this.#shown) {
        this.#shown = rule.left
        this.#card.hint(HOPS[rule.left] ?? BOOK.jump.hint)
        this.show?.ring(x, y - LOW, z, 5, 0.5, GOLD)
      }
      if (rule.aloft && this.#every(dt, 0.05)) show?.spark(x + (Math.random() - 0.5) * 1.6, y - 0.4, z + (Math.random() - 0.5) * 1.6, 0.18)
    } else if (rule instanceof Float) {
      const floor = this.#charm.footing.floor(x, y + 0.8, z)
      if (rule.sinking && !this.#sunk && y - floor < 0.9) {
        this.#sunk = true
        this.#burst(x, floor + 0.2, z, HOOP, 3, 0.8, 0.24, this.tone)
        this.show?.ring(x, floor, z, 5, 0.7, this.tone)
      }
      if (this.#every(dt, 0.62)) {
        this.show?.ring(x, floor + 0.04, z, 4.2, 0.8, this.tone)
        if (Math.random() < 0.3) magic.play('bubbles', { position: car.position, volume: 0.7 })
      }
    } else if (rule instanceof Feather) {
      if (this.#flying && !rule.aloft) {
        show?.crown(x, y - LOW, z, 10, 2.6, 0.46, CREAM)
        this.#world.audio.play('soft', { position: car.position, volume: 0.6, rate: 0.8 })
      }
      this.#flying = rule.aloft
      if (rule.aloft && this.#every(dt, 0.24)) show?.puff(x + (Math.random() - 0.5) * 2, y + 0.2, z + (Math.random() - 0.5) * 2, 0.15, { vy: -0.5, tone: CREAM, life: 1.2 })
    } else if (id === 'turbo' && pace > 12 && this.#every(dt, 0.045)) {
      const { position } = this.#world.car.exhaust
      show?.spark(position.x, position.y, position.z, 0.15)
    }
  }

  #lay(id: SpellId | null) {
    const { car } = this.#world.engine.ctx
    const burn = this.#burn
    const pace = Math.abs(car.speed)
    if (id === 'hue') {
      burn.flame = 0.22
      burn.wide = 0.3
      burn.life = 3.2
      burn.glitter = 1
      return this.#trail.lay(car.wheels, burn, pace)
    }
    if (id === 'turbo') {
      const [r, g, b] = TONES.turbo
      burn.tone[0] = r
      burn.tone[1] = g
      burn.tone[2] = b
      burn.flame = 0.3 + 0.75 * clamp(pace / 26)
      burn.wide = 0.25
      burn.life = 2.6
      burn.glitter = 0.15
      return this.#trail.lay(car.wheels, burn, pace)
    }
    this.#trail.lay(car.wheels, null, pace)
  }

  update(dt: number, time: number, glow: Glow) {
    const id = this.#id
    const car = this.#car
    const { x, y, z } = car.position
    this.#age += dt
    this.#dye.step(dt)
    if (id) this.#live(id, dt)
    this.#lay(id)
    this.#trail.update(dt)
    if (id === 'clone' && this.#charm.left < 0.45) this.#ghosts.close()
    this.#ghosts.update(dt, car, this.#floorAt, this.#meet, this.#merge)
    this.#swell = damp(this.#swell, id ? 1 : 0, id ? 5 : 4, dt)
    this.#dress(time, x, y, z)
    this.#card.update(this.#charm.total ? this.#charm.left / this.#charm.total : 0, dt)
    if (this.#swell < 0.02) return
    const [r, g, b] = this.tone
    const k = this.#swell * (0.9 + 0.1 * Math.sin(time * 5))
    glow.add(HALO, x, y + 0.7, z, 3.4, r * 0.2 * k, g * 0.2 * k, b * 0.2 * k)
    glow.add(POOL, x, this.#charm.footing.under.y > -1e3 && id === 'float' ? this.#charm.footing.floor(x, y + 0.8, z) + 0.12 : y - LOW + 0.1, z, 4, r * 0.4 * k, g * 0.4 * k, b * 0.4 * k)
    if (id !== 'turbo') return
    const { position, direction } = this.#world.car.exhaust
    const long = (1.6 + 2.6 * clamp(Math.abs(car.speed) / 30)) * (0.86 + 0.14 * Math.sin(time * 47))
    glow.add(BEAM, position.x, position.y, position.z, 0.85, 1.4, 2.6, 5, direction.x, direction.y, direction.z, long)
    glow.add(HALO, position.x, position.y, position.z, 0.9, 1.3, 2.2, 3.6)
  }

  #dress(time: number, x: number, y: number, z: number) {
    const { root, tone, run } = this.#aura
    this.#aura.shown = this.#swell > 0.02
    root.set(x, y - LOW - 0.1, z, 1)
    tone.set(this.tone[0], this.tone[1], this.tone[2], 1)
    run.set(-1, 0, this.#swell, time * (this.#id === 'turbo' ? 9 : 5))
  }
}
