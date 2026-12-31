import type { Collider, Ray, RayColliderIntersection, RayIntersection } from '@dimforge/rapier3d-compat'
import type { Dynamics } from './dynamics.ts'
import type { Vec } from './math.ts'

export const NEAR = 72
export const FAR = 88
const STRIDE = 8
const SURE = NEAR - STRIDE
const JUMP = 24
const AGAIN = 0.6
const ELBOW = 2.9
const CELL = 16
const BROAD = 40
const SLACK = 0.25
const EDGE = 2048

interface Fixed {
  collider: Collider
  x: number
  z: number
  reach: number
  on: boolean
  veiled: boolean
  late: boolean
  at: number
  beat: number
}

const cellOf = (metres: number) => Math.floor(metres / CELL)

const keyOf = (column: number, row: number) => (column + EDGE) * EDGE * 2 + row + EDGE

export class Scope {
  #dynamics: Dynamics
  #fixed: Fixed[] = []
  #seat = new Map<number, Fixed>()
  #cells = new Map<number, Fixed[]>()
  #broad: Fixed[] = []
  #near = { timeOfImpact: 0, normal: { x: 0, y: 0, z: 0 } } as RayIntersection
  #beat = 0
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
    const on = !Number.isFinite(this.#x) || Math.hypot(x - this.#x, z - this.#z) - reach < NEAR
    if (!on) collider.setEnabled(false)
    const item: Fixed = { collider, x, z, reach, on, veiled: false, late: false, at: this.#fixed.length, beat: 0 }
    this.#fixed.push(item)
    this.#seat.set(collider.handle, item)
    this.#file(item, true)
  }

  remove(handle: number) {
    const item = this.#seat.get(handle)
    if (!item) return
    this.#seat.delete(handle)
    this.#file(item, false)
    const last = this.#fixed.pop()!
    if (last === item) return
    last.at = item.at
    this.#fixed[last.at] = last
  }

  veil(handles: readonly number[]) {
    for (const item of this.#pick(handles)) {
      item.veiled = true
      if (item.on) item.collider.setEnabled((item.on = false))
    }
  }

  reveal(handles: readonly number[], focus: Vec, wary = true) {
    for (const item of this.#pick(handles)) {
      item.late = item.veiled && wary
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
      const item = this.#seat.get(handle)
      if (item) yield item
    }
  }

  #file(item: Fixed, keep: boolean) {
    const { x, z } = item
    if (!(item.reach < BROAD)) return this.#put(this.#broad, item, keep)
    const room = item.reach + SLACK
    const right = cellOf(x + room)
    const low = cellOf(z + room)
    for (let column = cellOf(x - room); column <= right; column++) {
      for (let row = cellOf(z - room); row <= low; row++) {
        const key = keyOf(column, row)
        let list = this.#cells.get(key)
        if (!list) this.#cells.set(key, (list = []))
        this.#put(list, item, keep)
      }
    }
  }

  #put(list: Fixed[], item: Fixed, keep: boolean) {
    if (keep) list.push(item)
    else list.splice(list.indexOf(item), 1)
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
    let rank = -1
    const { x, z } = ray.origin
    const { x: ux, z: uz } = ray.dir
    const size = ux * ux + uz * uz
    const beat = ++this.#beat
    const wide = CELL / Math.abs(ux)
    const tall = CELL / Math.abs(uz)
    let column = cellOf(x)
    let row = cellOf(z)
    let nextX = ux ? ((column + (ux > 0 ? 1 : 0)) * CELL - x) / ux : Infinity
    let nextZ = uz ? ((row + (uz > 0 ? 1 : 0)) * CELL - z) / uz : Infinity
    let list: Fixed[] | undefined = this.#broad
    for (let last = false; ; ) {
      for (let i = 0; list && i < list.length; i++) {
        const item: Fixed = list[i]
        if (item.on || item.beat === beat) continue
        item.beat = beat
        const { collider, reach } = item
        const dx = item.x - x
        const dz = item.z - z
        const along = size > 1e-9 ? Math.min(best, Math.max(0, (dx * ux + dz * uz) / size)) : 0
        const gx = dx - ux * along
        const gz = dz - uz * along
        if (gx * gx + gz * gz > reach * reach || collider.handle === ignore) continue
        if (!((collider.collisionGroups() >>> 16) & meets & 0xffff)) continue
        const near = collider.castRayAndGetNormal(ray, best, solid, this.#near)
        if (!near) continue
        const time = near.timeOfImpact
        if (time > best || (time === best && rank < item.at)) continue
        best = time
        rank = item.at
        spare.collider = collider
        spare.timeOfImpact = best
        spare.normal.x = near.normal.x
        spare.normal.y = near.normal.y
        spare.normal.z = near.normal.z
        hit = spare
      }
      if (last) return hit
      list = this.#cells.get(keyOf(column, row))
      const next = Math.min(nextX, nextZ)
      last = size <= 1e-9 || !(next <= best) || Math.abs(column) >= EDGE || Math.abs(row) >= EDGE
      if (nextX < nextZ) {
        nextX += wide
        column += ux > 0 ? 1 : -1
      } else {
        nextZ += tall
        row += uz > 0 ? 1 : -1
      }
    }
  }
}
