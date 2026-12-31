import type { Player } from '../draw/troupe.ts'
import { HALO, POOL, type Glow } from '../draw/glow.ts'
import { clamp, ease, facing, settle, wrap, type Random } from '../maths.ts'
import type { Prey } from '../pact.ts'
import type { Fx } from '../show/fx.ts'
import type { Net, Nets } from '../show/nets.ts'

export interface Mark {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  prey: Prey | null
  luck?: number
  aboard: () => boolean
}

export type SlingState = 'idle' | 'swing' | 'pull' | 'hold' | 'loose' | 'load'

const PULL = 0.8
const HOLD = 0.38
const SPEED = 27
const LUCK = 0.22
const HIT = 3.2
const BROAD = 6

export interface Mount {
  readonly player: Player
  readonly turret: string
  readonly pouch: string
  readonly mark: string
  readonly size: number
}

export class Sling {
  readonly mount: Mount
  state: SlingState = 'idle'
  age = 0
  turn = 0
  back = 0
  shots = 0
  readonly #nets: Nets
  readonly #fx: Fx
  readonly #random: Random
  readonly #caught: (net: Net, x: number, y: number, z: number) => boolean
  readonly #spot = { x: 0, y: 0, z: 0 }
  readonly #lead = { x: 0, y: 0, z: 0, seconds: 1 }
  #mark: Mark | null = null
  #flying: Net | null = null

  constructor(mount: Mount, nets: Nets, fx: Fx, random: Random, caught: (net: Net, x: number, y: number, z: number) => boolean) {
    this.mount = mount
    this.#nets = nets
    this.#fx = fx
    this.#random = random
    this.#caught = caught
  }

  get ready() {
    return this.state === 'idle'
  }

  get aiming() {
    return this.state === 'swing' || this.state === 'pull' || this.state === 'hold' ? this.#mark : null
  }

  aim(mark: Mark) {
    if (!this.ready) return false
    this.#mark = mark
    this.#go('swing')
    return true
  }

  stop() {
    this.#mark = null
    if (this.state !== 'load') this.#go('idle')
  }

  #go(state: SlingState) {
    this.state = state
    this.age = 0
  }

  #plan(mark: Mark) {
    const from = this.muzzle(this.#spot)
    const lead = this.#lead
    let seconds = 1
    for (let i = 0; i < 3; i++) {
      const x = mark.x + mark.vx * seconds
      const y = mark.y + mark.vy * seconds * 0.5
      const z = mark.z + mark.vz * seconds
      seconds = clamp(Math.hypot(x - from.x, y - from.y, z - from.z) / SPEED, 0.75, 2.8)
      lead.x = x
      lead.y = mark.prey ? y : 0.3
      lead.z = z
    }
    lead.seconds = seconds
    return lead
  }

  muzzle(out: { x: number; y: number; z: number }) {
    const { player, pouch, mark, size } = this.mount
    const [x, y, z] = player.model.marks[mark]
    return player.follow(player.bone(pouch), x, y + 2.04 * size, z + 0.36 * size, out)
  }

  home = (out: { x: number; y: number; z: number }) => {
    const { player, mark } = this.mount
    const [x, y, z] = player.model.marks[mark]
    return player.point(x, y + 0.9, z, out)
  }

  step(dt: number, time: number, yaw: number, steady: boolean, glow: Glow | null) {
    this.age += dt
    const mark = this.#mark
    let goal = Math.sin(time * 0.4 + this.mount.size) * 0.5
    let back = 0
    if (mark && (this.state === 'swing' || this.state === 'pull' || this.state === 'hold')) {
      if (!steady || !mark.aboard()) this.stop()
      else {
        const lead = this.#plan(mark)
        const { player, mark: name } = this.mount
        const [x, y, z] = player.model.marks[name]
        const at = player.point(x, y, z, this.#spot)
        goal = wrap(facing(lead.x - at.x, lead.z - at.z) - yaw)
        const off = Math.abs(wrap(goal - this.turn))
        if (this.state === 'swing' && off < 0.12 && this.age > 0.5) {
          this.#go('pull')
          this.#fx.sound('creak', at.x, at.y, at.z, 0.9, 1.3, 22)
        } else if (this.state === 'swing' && this.age > 4) this.stop()
        else if (this.state === 'pull' && this.age > PULL) this.#go('hold')
        else if (this.state === 'hold' && this.age > HOLD) this.#fire(mark, lead)
        if (glow && !mark.prey && this.state !== 'swing') this.warn(glow, lead.x, lead.z, 1)
      }
    }
    if (this.state === 'pull') back = ease(this.age / PULL)
    else if (this.state === 'hold') back = 1 + Math.sin(this.age * 60) * 0.02
    else if (this.state === 'loose') {
      back = Math.exp(-this.age * 7) * Math.cos(this.age * 34) * -0.75
      if (this.age > 0.7) this.#go('load')
    } else if (this.state === 'load' && this.age > 3.4 && !this.#out()) this.#go('idle')
    this.turn = wrap(this.turn + wrap(goal - this.turn) * settle(this.state === 'idle' ? 1.2 : 4.6, dt))
    this.back = back
    const { player, turret, pouch, size } = this.mount
    player.turn(player.bone(turret), 0, this.turn, 0)
    player.shift(player.bone(pouch), 0, -back * 0.55 * size, back * 1.5 * size)
    const shot = this.#flying
    if (glow && shot && shot.state === 'fly' && shot.shot && !shot.shot.prey) this.warn(glow, shot.shot.to.x, shot.shot.to.z, 1.3)
  }

  warn(glow: Glow, x: number, z: number, power: number) {
    const pulse = 0.75 + Math.sin(this.#fx.time * 16) * 0.25
    glow.add(POOL, x, 0.55, z, 4.4, 2.6 * power * pulse, 0.5 * power * pulse, 0.12 * power)
    glow.add(HALO, x, 0.7, z, 1.7, 0.42 * power * pulse, 0.1 * power * pulse, 0.02)
  }

  #out() {
    return !!this.#flying && this.#flying.state !== 'idle' && this.#flying.shot?.home === this.home
  }

  #fire(mark: Mark, lead: { x: number; y: number; z: number; seconds: number }) {
    const random = this.#random
    const from = this.muzzle(this.#spot)
    const lucky = mark.prey ? random() < (mark.luck ?? LUCK) : true
    const off = lucky ? 0 : HIT + 2 + random() * 5
    const turn = random() * Math.PI * 2
    const net = this.#nets.cast({
      from: { x: from.x, y: from.y, z: from.z },
      to: { x: lead.x + Math.cos(turn) * off, y: lead.y + (mark.prey && !lucky ? (random() - 0.6) * 5 : 0), z: lead.z + Math.sin(turn) * off },
      seconds: lead.seconds,
      size: 1.25,
      prey: mark.prey,
      home: this.home,
      hold: 2.6 + random() * 1.4,
      wide: !lucky && mark.prey!.size > BROAD,
      landed: mark.prey ? undefined : (x, y, z) => this.#caught(this.#flying!, x, y, z)
    })
    this.#flying = net
    this.shots++
    mark.prey?.threatened(from)
    this.#mark = null
    this.#fx.sound('shot', from.x, from.y, from.z, 0.9, 1, 34)
    this.#fx.sound('net', from.x, from.y, from.z, 0.7, 1.1, 24)
    this.#go('loose')
  }
}
