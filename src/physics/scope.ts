import type { Collider, Ray, RayColliderIntersection } from '@dimforge/rapier3d-compat'
import type { Dynamics } from './dynamics.ts'
import type { Vec } from './math.ts'

export const NEAR = 72
export const FAR = 88
const STRIDE = 8
const SURE = NEAR - STRIDE
const JUMP = 24
const AGAIN = 0.6
const ELBOW = 2.9

interface Fixed {
  collider: Collider
  x: number
  z: number
  reach: number
  on: boolean
  veiled: boolean
  late: boolean
}

export class Scope {
  #dynamics: Dynamics
  #fixed: Fixed[] = []
  #seat = new Map<number, number>()
  #x = Infinity
  #y = 0
  #z = Infinity
  #wait = 0
  #late = 0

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
    this.#fixed.push({ collider, x, z, reach, on, veiled: false, late: false })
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

  veil(handles: readonly number[]) {
    for (const item of this.#pick(handles)) {
      item.veiled = true
      if (item.on) item.collider.setEnabled((item.on = false))
    }
  }

  reveal(handles: readonly number[], focus: Vec) {
    for (const item of this.#pick(handles)) {
      item.late = item.veiled
      item.veiled = false
    }
    if (Number.isFinite(this.#x)) this.#stand(focus)
    this.#sift()
  }

  follow(focus: Vec, dt: number) {
    this.#wait -= dt
    const moved = Math.hypot(focus.x - this.#x, focus.z - this.#z)
    if (Number.isNaN(moved) || (moved < STRIDE && (this.#wait > 0 || !(this.#dynamics.stray || this.#late)))) return false
    this.#wait = AGAIN
    this.#stand(focus)
    this.#sift()
    this.#dynamics.follow(focus.x, focus.z)
    return moved > JUMP
  }

  #stand({ x, y, z }: Vec) {
    this.#x = x
    this.#y = y
    this.#z = z
  }

  *#pick(handles: readonly number[]) {
    for (const handle of handles) {
      const at = this.#seat.get(handle)
      if (at !== undefined) yield this.#fixed[at]
    }
  }

  #sift() {
    const placed = Number.isFinite(this.#x)
    this.#late = 0
    for (const item of this.#fixed) {
      const dx = item.x - this.#x
      const dz = item.z - this.#z
      const limit = (item.on ? FAR : NEAR) + item.reach
      let on = !item.veiled && (!placed || dx * dx + dz * dz < limit * limit)
      if (item.late) {
        item.late = on && placed && this.#touches(item.collider)
        if (item.late) {
          on = false
          this.#late++
        }
      }
      if (on === item.on) continue
      item.on = on
      item.collider.setEnabled(on)
    }
  }

  #touches(collider: Collider) {
    const found = collider.projectPoint({ x: this.#x, y: this.#y, z: this.#z }, true)
    return !!found && (found.isInside || Math.hypot(found.point.x - this.#x, found.point.y - this.#y, found.point.z - this.#z) < ELBOW)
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
