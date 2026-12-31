import { PACE } from '../../physics/pace.ts'
import type { Vehicle } from '../../physics/vehicle.ts'
import type { PhysicsPart } from '../../physics/world.ts'
import { BOOK, type SpellId } from '../book.ts'
import { Feather } from './feather.ts'
import { Float } from './float.ts'
import { Footing, type Haven } from './footing.ts'
import type { Pedals, Rule } from './hold.ts'
import { Jump } from './jump.ts'
import { Turbo } from './turbo.ts'
import { Watch } from './watch.ts'

export interface Audience {
  landed?(last: boolean): void
  ended?(id: SpellId): void
  fetched?(): void
}

const FRESH = 0.3
const GRACE = 0.25
const TRIES = 2

export class Charm implements PhysicsPart {
  readonly footing: Footing
  readonly watch: Watch
  id: SpellId | null = null
  left = 0
  total = 0
  rule: Rule | null = null
  watching = false
  #vehicle: Vehicle
  #audience: Audience
  #detach: () => void
  #next = 0
  #tries = 0
  #origin: Haven

  constructor(vehicle: Vehicle, audience: Audience = {}) {
    this.#vehicle = vehicle
    this.#audience = audience
    this.footing = new Footing(vehicle)
    this.#origin = { ...this.footing.haven }
    this.watch = new Watch(vehicle, this.footing)
    this.#detach = vehicle.physics.attach(this)
  }

  get ending() {
    return this.id !== null && this.left <= 0
  }

  cast(id: SpellId, seconds = BOOK[id].seconds) {
    const vehicle = this.#vehicle
    if (vehicle.ride || vehicle.wrecked) return false
    const known = this.watching || this.rule !== null
    this.#close()
    if (!known) this.#moor()
    this.id = id
    this.left = this.total = seconds
    this.rule = this.#make(id, seconds)
    return true
  }

  #make(id: SpellId, seconds: number): Rule | null {
    const vehicle = this.#vehicle
    const { footing } = this
    if (id === 'float') return new Float(vehicle, footing, seconds)
    if (id === 'feather') return new Feather(vehicle, footing, seconds)
    if (id === 'turbo') return new Turbo(vehicle, footing)
    if (id === 'jump') return new Jump(vehicle, footing, (last) => this.#audience.landed?.(last))
    return null
  }

  #moor() {
    const { safe } = this.#vehicle
    this.footing.keep(safe.x, safe.y, safe.z, safe.yaw, false)
    this.#mark()
    Object.assign(this.#origin, this.footing.haven)
  }

  #mark() {
    const { watch } = this
    const vehicle = this.#vehicle
    let touching = 0
    for (const { contact } of vehicle.wheels) if (contact) touching++
    if (watch.hold.read(vehicle).up.y > 0.8 && (touching > 2 || vehicle.state.afloat === true)) watch.judge()
  }

  #close() {
    if (this.rule instanceof Jump) this.rule.stop()
    this.rule = null
  }

  steer(input: Pedals, free = true) {
    if (free || !(this.rule instanceof Turbo)) this.rule?.steer?.(input)
  }

  stop() {
    const { id } = this
    this.#close()
    this.watching = false
    this.id = null
    this.left = 0
    if (id) this.#audience.ended?.(id)
  }

  after(dt: number) {
    const { id } = this
    const vehicle = this.#vehicle
    if (id === null && !this.watching) return
    if (vehicle.wrecked || (vehicle.ride && !this.watching)) return this.stop()
    vehicle.spare(GRACE)
    const real = dt / PACE
    if (id !== null) this.#run(id, real, dt)
    if (!this.watching || vehicle.ride) return
    const verdict = this.watch.after(real)
    if (verdict === 'wait') return
    if (verdict === 'home' && this.#tries < TRIES) {
      if (this.#tries++) Object.assign(this.footing.haven, this.#origin)
      vehicle.carry(this.watch.ride())
      this.#audience.fetched?.()
      this.watch.begin()
    } else this.watching = false
  }

  #run(id: SpellId, real: number, dt: number) {
    const { rule } = this
    this.left -= real
    if (rule && !rule.over) {
      if (this.left <= 0) rule.finish()
      rule.after(real, dt)
      if (rule instanceof Jump || rule instanceof Turbo) this.#trail(real)
    }
    if (rule ? !rule.over : this.left > 0) return
    this.#close()
    this.id = null
    this.left = 0
    this.watching = id !== 'clone' && id !== 'hue'
    this.#tries = 0
    if (this.watching) this.watch.begin()
    this.#audience.ended?.(id)
  }

  #trail(real: number) {
    this.#next -= real
    if (this.#next > 0 || this.#vehicle.airTime > 0) return
    this.#next = FRESH
    this.#mark()
  }

  dispose() {
    this.stop()
    this.#detach()
  }
}
