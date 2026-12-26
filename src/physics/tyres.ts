import type { BodyState } from './body.ts'
import { MASS, SWING } from './car.ts'
import { vec } from './math.ts'
import { SURFACES } from './surfaces.ts'
import type { Wheel } from './wheel.ts'

export interface Pedals {
  pull: number
  brake: number
  hard: boolean
  slide: number
  free: number
  grip: number
}

const GRIP = 0.93
const ALONG = 0.5
const BITE = 0.25
const ROLL = 0.12
const PASSES = 6

interface Hold {
  rx: number
  ry: number
  rz: number
  sx: number
  sy: number
  sz: number
  along: number
  across: number
  limit: number
  brake: number
  drive: number
}

export class Tyres {
  readonly holds: Hold[] = Array.from({ length: 4 }, () => ({ rx: 0, ry: 0, rz: 0, sx: 0, sy: 0, sz: 0, along: 0, across: 0, limit: 0, brake: 0, drive: 0 }))
  #velocity = vec()

  solve(own: BodyState, wheels: Wheel[], pedals: Pedals, dt: number) {
    const { centre, up, velocity, spin } = own
    let total = 0
    let touching = 0
    for (const wheel of wheels) {
      if (!wheel.contact) continue
      total += wheel.load
      touching++
    }
    const share = (MASS * dt) / (pedals.hard ? Math.max(3, touching) : 4)
    const drive = total > 0 ? (pedals.pull * MASS * dt) / total : 0
    const bite = pedals.hard ? BITE : ALONG
    for (let i = 0; i < 4; i++) {
      const wheel = wheels[i]
      wheel.forward = wheel.sideways = 0
      if (!wheel.contact) continue
      const hold = this.holds[i]
      const { point, ahead, side, seat } = wheel
      hold.rx = point.x - centre.x
      hold.ry = point.y - centre.y
      hold.rz = point.z - centre.z
      const height = (hold.rx * up.x + hold.ry * up.y + hold.rz * up.z) * (1 - ROLL)
      hold.sx = hold.rx - up.x * height
      hold.sy = hold.ry - up.y * height
      hold.sz = hold.rz - up.z * height
      hold.along = 1 / (1 / MASS + lever(hold.rx, hold.ry, hold.rz, ahead.x, ahead.y, ahead.z) / SWING)
      hold.across = 1 / (1 / MASS + lever(hold.sx, hold.sy, hold.sz, side.x, side.y, side.z) / SWING)
      const loose = seat.front ? 1 : 1 - pedals.slide
      hold.limit = GRIP * pedals.grip * loose * SURFACES[wheel.surface].grip * wheel.load * dt
      hold.brake = pedals.brake * share * (1 - pedals.free * (seat.front ? 1 : 0.8))
      hold.drive = drive * wheel.load
    }
    for (let pass = 0; pass < PASSES; pass++) {
      for (let i = 0; i < 4; i++) {
        const wheel = wheels[i]
        if (!wheel.contact) continue
        const hold = this.holds[i]
        const { ahead, side, ground } = wheel
        const { rx, ry, rz, sx, sy, sz } = hold
        const forward = (velocity.x + spin.y * rz - spin.z * ry - ground.x) * ahead.x + (velocity.y + spin.z * rx - spin.x * rz - ground.y) * ahead.y + (velocity.z + spin.x * ry - spin.y * rx - ground.z) * ahead.z
        const sideways = (velocity.x + spin.y * sz - spin.z * sy - ground.x) * side.x + (velocity.y + spin.z * sx - spin.x * sz - ground.y) * side.y + (velocity.z + spin.x * sy - spin.y * sx - ground.z) * side.z
        const wanted = wheel.forward - forward * hold.along
        let along = hold.brake > 0 ? Math.min(hold.brake, Math.max(-hold.brake, wanted)) : 0
        along += hold.drive
        let across = wheel.sideways - sideways * hold.across
        const strain = Math.sqrt(along * along * bite * bite + across * across)
        if (strain > hold.limit) {
          const cut = strain > 0 ? hold.limit / strain : 0
          along *= cut
          across *= cut
        }
        const df = along - wheel.forward
        const ds = across - wheel.sideways
        wheel.forward = along
        wheel.sideways = across
        own.hit(ahead.x * df, ahead.y * df, ahead.z * df, rx, ry, rz)
        own.hit(side.x * ds, side.y * ds, side.z * ds, sx, sy, sz)
      }
    }
  }

  settle(own: BodyState, wheel: Wheel) {
    const v = own.velocityAt(wheel.point, this.#velocity)
    const { ahead, side, ground } = wheel
    const x = v.x - ground.x
    const y = v.y - ground.y
    const z = v.z - ground.z
    wheel.running = x * ahead.x + y * ahead.y + z * ahead.z
    wheel.sliding = x * side.x + y * side.y + z * side.z
  }
}

const lever = (rx: number, ry: number, rz: number, nx: number, ny: number, nz: number) => {
  const x = ry * nz - rz * ny
  const y = rz * nx - rx * nz
  const z = rx * ny - ry * nx
  return x * x + y * y + z * z
}
