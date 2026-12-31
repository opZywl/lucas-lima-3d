import { MathUtils, Vector3 } from 'three/webgpu'
import type { CarState } from '../types'

const PLACES = [{ x: 193, z: 5.4, look: new Vector3(289.4, 95, 120.3) }]
const NEAR = 6
const FACING = 0.9
const STAY = 6
const LEAVE = 1.9
const ROLLING = 1.5
const ROOM = 0.84

const met = ({ x, z, look }: (typeof PLACES)[number], { position, forward }: CarState) => {
  const dx = look.x - x
  const dz = look.z - z
  return Math.hypot(position.x - x, position.z - z) < NEAR && dx * forward.x + dz * forward.z > FACING * Math.hypot(dx, dz)
}

export class Vista {
  share = 0
  #look = PLACES[0].look
  #left = 0
  #fade = 0

  arrive(car: CarState, still: boolean) {
    const place = still ? undefined : PLACES.find((one) => met(one, car))
    if (place) this.#look = place.look
    this.#left = STAY
    this.#fade = this.share = place ? 1 : 0
  }

  leave() {
    this.#left = 0
  }

  step({ velocity }: CarState, waits: boolean, dt: number) {
    if (this.share === 0) return
    if (Math.hypot(velocity.x, velocity.z) > ROLLING) this.leave()
    else if (!waits) this.#left -= dt
    if (this.#left <= 0) this.#fade = Math.max(0, this.#fade - dt / LEAVE)
    this.share = MathUtils.smootherstep(this.#fade, 0, 1)
  }

  lift(eye: Vector3, target: Vector3, fov: number) {
    const { x, y, z } = this.#look
    const flat = Math.hypot(target.x - eye.x, target.z - eye.z)
    const low = Math.atan2(target.y - eye.y, flat)
    const top = Math.atan2(y - eye.y, Math.hypot(x - eye.x, z - eye.z)) - Math.atan(ROOM * Math.tan((fov * Math.PI) / 360))
    target.y = eye.y + Math.tan(low + Math.max(0, top - low) * this.share) * flat
  }
}
