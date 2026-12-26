import type { Collider, Ray, RayColliderIntersection } from '@dimforge/rapier3d-compat'
import type { Dynamics } from './dynamics.ts'
import type { Vec } from './math.ts'

export const NEAR = 72
export const FAR = 88
const STRIDE = 8
const SURE = NEAR - STRIDE
const JUMP = 24
const AGAIN = 0.6

interface Fixed {
  collider: Collider
  x: number
  z: number
  reach: number
  on: boolean
}

export class Scope {
  #dynamics: Dynamics
  #fixed: Fixed[] = []
  #seat = new Map<number, number>()
  #x = Infinity
  #z = Infinity
  #wait = 0

  constructor(dynamics: Dynamics) {
    this.#dynamics = dynamics
  }

  get awake() {
    let count = 0
    for (const { on } of this.#fixed) if (on) count++
    return count
  }

  add(collider: Collider, x: number, z: number, reach: number) {
    this.#seat.set(collider.handle, this.#fixed.length)
    const on = !Number.isFinite(this.#x) || Math.hypot(x - this.#x, z - this.#z) - reach < NEAR
    if (!on) collider.setEnabled(false)
    this.#fixed.push({ collider, x, z, reach, on })
  }

  remove(handle: number) {
    const at = this.#seat.get(handle)
    if (at === undefined) return
    this.#seat.delete(handle)
    const last = this.#fixed.pop()!
    if (at >= this.#fixed.length) return
    this.#fixed[at] = last
    this.#seat.set(last.collider.handle, at)
  }

  follow(focus: Vec, dt: number) {
    this.#wait -= dt
    const moved = Math.hypot(focus.x - this.#x, focus.z - this.#z)
    if (Number.isNaN(moved) || (moved < STRIDE && (this.#wait > 0 || !this.#dynamics.stray))) return false
    this.#wait = AGAIN
    const { x, z } = focus
    this.#x = x
    this.#z = z
    for (const item of this.#fixed) {
      const dx = item.x - x
      const dz = item.z - z
      const limit = (item.on ? FAR : NEAR) + item.reach
      const on = dx * dx + dz * dz < limit * limit
      if (on === item.on) continue
      item.on = on
      item.collider.setEnabled(on)
    }
    this.#dynamics.follow(x, z)
    return moved > JUMP
  }

  leaves(origin: Vec, direction: Vec, max: number) {
    const reach = SURE * SURE
    const x = origin.x - this.#x
    const z = origin.z - this.#z
    if (x * x + z * z > reach) return true
    const ex = x + direction.x * max
    const ez = z + direction.z * max
    return ex * ex + ez * ez > reach
  }

  cast(ray: Ray, max: number, solid: boolean, meets: number, found: RayColliderIntersection | null, spare: RayColliderIntersection, ignore?: number) {
    let best = found ? found.timeOfImpact : max
    let hit = found
    const { origin, dir } = ray
    const size = dir.x * dir.x + dir.z * dir.z
    for (const { collider, x, z, reach, on } of this.#fixed) {
      if (on || collider.handle === ignore) continue
      const dx = x - origin.x
      const dz = z - origin.z
      const along = size > 1e-9 ? Math.min(best, Math.max(0, (dx * dir.x + dz * dir.z) / size)) : 0
      const gx = dx - dir.x * along
      const gz = dz - dir.z * along
      if (gx * gx + gz * gz > reach * reach) continue
      if (!((collider.collisionGroups() >>> 16) & meets & 0xffff)) continue
      const near = collider.castRayAndGetNormal(ray, best, solid)
      if (!near || near.timeOfImpact >= best) continue
      best = near.timeOfImpact
      spare.collider = collider
      spare.timeOfImpact = best
      spare.normal.x = near.normal.x
      spare.normal.y = near.normal.y
      spare.normal.z = near.normal.z
      hit = spare
    }
    return hit
  }
}
