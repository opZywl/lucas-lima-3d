import { MathUtils, Vector3, type PerspectiveCamera } from 'three/webgpu'
import type { RayFilter } from '../physics/groups.ts'
import type { CarState, Ground } from '../types'
import type { Stage } from '../ui/room.ts'

type Clear = (from: Vector3, to: Vector3, filter: RayFilter) => number

const COME = 0.9
const LEAVE = 0.6
const ROUND = 2.5
const AWAY = 7.5
const AFLOAT = 1.25
const CLOSEST = 2.4
const RISE = 0.2
const CHEST = 1.2
const LOW = 0.6
const GAP = 0.35
const FILL = 0.88
const WIDEST = 100
const DEEP = 0.4
const TURN = Math.PI * 2
const ANGLES = [2.5, -2.5, 1.95, -1.95, 0.7, -0.7]
const WAYS = [[1, 0], [-1, 0], [1, 0.25], [-1, 0.25], [1, 0.45], [-1, 0.45]] as const
const LANES = [0, -0.5, 0.5]
const STEPS = 10
const SIDES = [-1, 1]
const CORNERS = SIDES.flatMap((x) => SIDES.flatMap((z) => [new Vector3(x * 1.1, -0.45, z * 2), new Vector3(x * 1.1, 1.1, z * 2), new Vector3(x * 0.7, 3.2, z * 0.7 + 0.36)]))

const { clamp, degToRad, euclideanModulo, lerp, radToDeg, smootherstep } = MathUtils
const turnOf = (angle: number) => euclideanModulo(angle + Math.PI, TURN) - Math.PI

export class Mirror {
  still = false
  #camera: PerspectiveCamera
  #ground: Ground
  #clear: Clear
  #on = false
  #share = 0
  #seconds = COME
  #turn = 0
  #reach = AWAY
  #high = 0
  #hand = 1
  #dip = 0
  #cut = false
  #fov = 50
  #aside = 0
  #under = 0
  #heart = new Vector3()
  #look = new Vector3()
  #spot = new Vector3()
  #right = new Vector3()
  #above = new Vector3()
  #at = new Vector3()
  #level = new Vector3(0, 1, 0)

  constructor(camera: PerspectiveCamera, ground: Ground, clear: Clear) {
    this.#camera = camera
    this.#ground = ground
    this.#clear = clear
  }

  show(stage: Stage | null, car: CarState) {
    this.#on = stage !== null
    if (!stage) return
    this.#pose(car)
    this.#fit(stage, car)
    if (this.#share === 0) this.#plan()
  }

  update(dt: number, car: CarState) {
    if (!this.#on && this.#share === 0) return
    const step = this.still || this.#cut ? 1 : dt / (this.#on ? this.#seconds : LEAVE)
    this.#share = clamp(this.#share + (this.#on ? step : -step), 0, 1)
    const k = smootherstep(this.#share, 0, 1)
    if (k === 0) return
    const camera = this.#camera
    const { position } = camera
    const heart = this.#center(car)
    const look = camera.getWorldDirection(this.#look).multiplyScalar(position.distanceTo(heart)).add(position)
    this.#along(this.#at.copy(position), k, 0, position)
    camera.up.lerp(this.#level, k).normalize()
    camera.lookAt(look.lerp(heart, k))
    camera.fov = lerp(camera.fov, this.#fov, k)
    camera.setViewOffset(camera.aspect, 1, this.#aside * k * camera.aspect, this.#under * k, camera.aspect, 1)
    camera.view!.enabled = false
    camera.updateMatrixWorld()
  }

  #center({ position: { x, y, z } }: CarState) {
    return this.#heart.set(x, y + CHEST, z)
  }

  #arc(from: number) {
    const gap = turnOf(this.#turn - from)
    return gap * this.#hand < 0 ? gap + TURN * this.#hand : gap
  }

  #along(from: Vector3, k: number, lane: number, out: Vector3) {
    const heart = this.#heart
    const dx = from.x - heart.x
    const dz = from.z - heart.z
    const start = Math.atan2(dx, dz)
    const angle = start + this.#arc(start) * k
    const far = lerp(Math.hypot(dx, dz), this.#reach, k) * (1 - this.#dip * Math.sin(Math.PI * k)) + lane
    return out.set(heart.x + Math.sin(angle) * far, lerp(from.y, this.#high, k), heart.z + Math.cos(angle) * far)
  }

  #plan() {
    const { position } = this.#camera
    const start = Math.atan2(position.x - this.#heart.x, position.z - this.#heart.z)
    const short = turnOf(this.#turn - start) < 0 ? -1 : 1
    let best = -1
    let [hand, dip] = [short, 0]
    for (const [side, deep] of WAYS) {
      this.#hand = side * short
      this.#dip = deep
      const share = this.#sweep(position)
      if (share <= best) continue
      best = share
      hand = this.#hand
      dip = deep
      if (share === 1) break
    }
    this.#hand = hand
    this.#dip = dip
    this.#cut = best < 1
    this.#seconds = COME * Math.max(1, Math.abs(this.#arc(start)) / ROUND)
  }

  #sweep(from: Vector3) {
    let free = 0
    for (const lane of LANES) {
      this.#along(from, 0, lane, this.#at)
      for (let i = 1; i <= STEPS; i++) {
        this.#along(from, i / STEPS, lane, this.#spot)
        if (this.#clear(this.#at, this.#spot, 'any') === 1) free++
        this.#at.copy(this.#spot)
      }
    }
    return free / (LANES.length * STEPS)
  }

  #pose(car: CarState) {
    const { forward, afloat } = car
    const heart = this.#center(car)
    const away = AWAY * (afloat ? AFLOAT : 1)
    const yaw = Math.atan2(-forward.x, -forward.z)
    const { x, z } = this.#camera.position
    const side = turnOf(Math.atan2(x - heart.x, z - heart.z) - yaw) < 0 ? -1 : 1
    let best = 0
    for (const angle of ANGLES) {
      const turn = yaw + angle * side
      const share = this.#clear(heart, this.#place(turn, away), 'solid')
      if (share < best + 0.05) continue
      best = share
      this.#turn = turn
      if (share === 1) break
    }
    const far = best === 1 ? away : away * best - GAP
    if (far < CLOSEST) return this.#stay()
    const spot = this.#place(this.#turn, far)
    spot.y = Math.max(spot.y, Math.max(this.#ground.height(spot.x, spot.z), this.#ground.water(spot.x, spot.z)) + LOW)
    this.#reach = Math.hypot(spot.x - heart.x, spot.z - heart.z)
    this.#high = spot.y
  }

  #stay() {
    const { x, y, z } = this.#spot.copy(this.#camera.position)
    this.#turn = Math.atan2(x - this.#heart.x, z - this.#heart.z)
    this.#reach = Math.hypot(x - this.#heart.x, z - this.#heart.z)
    this.#high = y
  }

  #place(turn: number, far: number) {
    const { x, y, z } = this.#heart
    return this.#spot.set(x + Math.sin(turn) * far, y + far * RISE, z + Math.cos(turn) * far)
  }

  #fit({ room, width, height }: Stage, { position, quaternion }: CarState) {
    const at = this.#at
    const sight = this.#look.subVectors(this.#heart, this.#spot).normalize()
    const right = this.#right.crossVectors(sight, this.#level).normalize()
    const above = this.#above.crossVectors(right, sight)
    let west = Infinity
    let east = -Infinity
    let low = Infinity
    let high = -Infinity
    for (const corner of CORNERS) {
      at.copy(corner).applyQuaternion(quaternion).add(position).sub(this.#spot)
      const deep = Math.max(DEEP, at.dot(sight))
      const across = at.dot(right) / deep
      const up = at.dot(above) / deep
      west = Math.min(west, across)
      east = Math.max(east, across)
      low = Math.min(low, up)
      high = Math.max(high, up)
    }
    const least = height / (2 * Math.tan(degToRad(WIDEST / 2)))
    const scale = Math.max(least, Math.min(room.width / (east - west), room.height / (high - low)) * FILL)
    this.#fov = radToDeg(Math.atan(height / (2 * scale))) * 2
    this.#aside = 0.5 - (room.left + room.width / 2 - ((west + east) / 2) * scale) / width
    this.#under = 0.5 - (room.top + room.height / 2 + ((low + high) / 2) * scale) / height
  }
}
