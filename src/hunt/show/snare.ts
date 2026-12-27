import type { Vector3 } from 'three/webgpu'
import type { Physics } from '../../physics/world.ts'
import { PACE } from '../../physics/pace.ts'
import type { World } from '../../world/world.ts'
import { clamp } from '../maths.ts'
import type { Fx } from './fx.ts'
import type { Net, Nets } from './nets.ts'

const HELD = 2.5
const SHAKE = 0.34
const LIMIT = 8.2
const CATCH = 3.1
const TELL = 2
const TOP = 2.15

export class Snare {
  left = 0
  taken = 0
  readonly #world: World
  readonly #nets: Nets
  readonly #fx: Fx
  readonly #detach: () => void
  #net: Net | null = null
  #side = 0
  #told = 0

  constructor(world: World, physics: Physics, nets: Nets, fx: Fx) {
    this.#world = world
    this.#nets = nets
    this.#fx = fx
    this.#detach = physics.attach({ before: (dt) => this.#drag(dt) })
  }

  get car() {
    return this.#world.engine.ctx.car
  }

  try(net: Net, x: number, y: number, z: number) {
    const { car } = this
    const { position } = car
    if (this.left > 0 || Math.hypot(position.x - x, position.z - z) > CATCH || Math.abs(position.y - y) > 4) return false
    this.left = HELD
    this.taken++
    this.#net = net
    this.#side = 0
    this.#fx.slap(position.x, position.y, position.z)
    this.#fx.sound('snow', position.x, position.y, position.z, 1, 1.3)
    this.#fx.sound('metal', position.x, position.y, position.z, 0.4, 1.6)
    this.#world.engine.ctx.events.emit('netted', { seconds: HELD })
    if (this.#told++ < TELL) this.#world.engine.ctx.events.emit('toast', { text: { en: 'Netted!', pt: 'Caiu na rede!' }, detail: { en: 'Steer left and right to shake it off.', pt: 'Vire para os lados para se soltar.' } })
    return true
  }

  #drag(dt: number) {
    if (this.left <= 0) return
    const { body } = this.#world.vehicle as any
    const v = body.linvel()
    const flat = Math.hypot(v.x, v.z) * PACE
    if (flat <= LIMIT) return
    const k = 1 - clamp((flat - LIMIT) * 0.16 * dt * PACE * 2, 0, 0.22)
    body.setLinvel({ x: v.x * k, y: v.y, z: v.z * k }, true)
  }

  step(dt: number, time: number) {
    if (this.left <= 0) return
    const { car } = this
    this.left -= dt
    const side = Math.abs(car.steer) > 0.3 ? Math.sign(car.steer) : 0
    if (side && side !== this.#side) {
      if (this.#side) this.left -= SHAKE
      this.#side = side
    }
    const net = this.#net
    if (!net) return
    if (this.left <= 0) {
      this.release()
      return
    }
    const { player } = net
    const { position, quaternion } = car
    const up = lifted(position, quaternion, TOP)
    player.hidden = false
    player.scale = 1
    player.x = up.x
    player.y = up.y
    player.z = up.z
    player.bind(quaternion.x, quaternion.y, quaternion.z, quaternion.w)
    net.drape(time, 1 + (HELD - this.left) * 0.6 + Math.abs(car.steer) * 1.4)
    player.stale = true
  }

  release() {
    const net = this.#net
    this.left = 0
    this.#net = null
    if (!net) return
    const { position } = this.car
    net.x = position.x
    net.y = position.y + 0.8
    net.z = position.z
    this.#nets.tear(net)
  }

  dispose() {
    this.#detach()
  }
}

const out = { x: 0, y: 0, z: 0 }
function lifted(at: Vector3, q: { x: number; y: number; z: number; w: number }, up: number) {
  out.x = at.x + 2 * (q.x * q.y - q.w * q.z) * up
  out.y = at.y + (1 - 2 * (q.x * q.x + q.z * q.z)) * up
  out.z = at.z + 2 * (q.y * q.z + q.w * q.x) * up
  return out
}
