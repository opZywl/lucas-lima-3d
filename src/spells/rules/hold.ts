import { PACE } from '../../physics/pace.ts'
import { quat, vec } from '../../physics/math.ts'
import type { Vehicle } from '../../physics/vehicle.ts'

export class Hold {
  readonly at = vec()
  readonly go = vec()
  readonly spin = vec()
  readonly turn = quat()
  readonly up = vec(0, 1, 0)
  yaw = 0
  ahead = 0
  aside = 0
  #own = vec()
  #owned = false

  read({ body }: Vehicle) {
    const { at, go, spin, turn, up } = this
    body.translation(at)
    body.linvel(go)
    body.angvel(spin)
    body.rotation(turn)
    go.x *= PACE
    go.y *= PACE
    go.z *= PACE
    spin.x *= PACE
    spin.y *= PACE
    spin.z *= PACE
    const { x, y, z, w } = turn
    up.x = 2 * (x * y - w * z)
    up.y = 1 - 2 * (x * x + z * z)
    up.z = 2 * (y * z + w * x)
    const fx = -2 * (x * z + w * y)
    const fz = 2 * (x * x + y * y) - 1
    if (fx * fx + fz * fz > 0.01) this.yaw = Math.atan2(-fx, -fz)
    const s = Math.sin(this.yaw)
    const c = Math.cos(this.yaw)
    this.ahead = -go.x * s - go.z * c
    this.aside = go.x * c - go.z * s
    return this
  }

  drive(ahead: number, aside: number) {
    const s = Math.sin(this.yaw)
    const c = Math.cos(this.yaw)
    this.ahead = ahead
    this.aside = aside
    this.go.x = aside * c - ahead * s
    this.go.z = -aside * s - ahead * c
  }

  stand(pitch: number, roll: number, yawing: number, pull: number, share: number) {
    const { spin, up } = this
    const own = this.#own
    if (this.#owned) {
      spin.x = own.x
      spin.y = own.y
      spin.z = own.z
    }
    this.#owned = true
    const s = Math.sin(this.yaw)
    const c = Math.cos(this.yaw)
    const x = roll * c + pitch * s
    const z = -roll * s + pitch * c
    const y = Math.sqrt(Math.max(0.2, 1 - x * x - z * z))
    let ax = up.y * z - up.z * y
    const ay = up.z * x - up.x * z
    let az = up.x * y - up.y * x
    if (up.y < -0.9) {
      ax -= s
      az -= c
    }
    spin.x += (ax * pull - spin.x) * share
    spin.y += (ay * pull + yawing - spin.y) * share
    spin.z += (az * pull - spin.z) * share
    own.x = spin.x
    own.y = spin.y
    own.z = spin.z
  }

  loose() {
    this.#owned = false
  }

  write({ body }: Vehicle, lift = 0) {
    const { go, spin } = this
    go.x /= PACE
    go.y = go.y / PACE + lift
    go.z /= PACE
    spin.x /= PACE
    spin.y /= PACE
    spin.z /= PACE
    body.setLinvel(go, true)
    body.setAngvel(spin, true)
  }
}

export type Pedals = Vehicle['input']

export interface Rule {
  readonly over: boolean
  steer?(input: Pedals): void
  after(real: number, dt: number): void
  finish(): void
}
