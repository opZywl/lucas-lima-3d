import { Vector3 } from 'three/webgpu'
import type { View } from '../../camera/rig.ts'
import type { World } from '../../world/world.ts'
import { clamp, damp, ease, lerp, wrapAngle } from '../../wings/math.ts'
import type { Pose, Shot } from './course.ts'
import type { Flight } from './flight.ts'
import type { Rug } from './rug.ts'

const BLEND = 1.7
const PATIENCE = 2.6
const LOW = 0.8
const CALM = { angle: 0.42, lift: 0.36, far: 11, high: 1.7, lead: 1, fov: 54 }
const PROW = { up: 2.15, back: 1.1, ahead: 14, fov: 66 }
const VIEWS = 3

export function frame(pose: Pose, shot: Shot, orbit: number, tilt: number, zoom: number, eye: Vector3, look: Vector3) {
  const { x, y, z, yaw } = pose
  look.set(x - Math.sin(yaw) * shot.lead, y + shot.high, z - Math.cos(yaw) * shot.lead)
  const lift = clamp(shot.lift + tilt, -0.5, 1.3)
  const angle = shot.angle + orbit
  const flat = Math.cos(lift) * shot.far * zoom
  eye.set(look.x + Math.sin(angle) * flat, look.y + Math.sin(lift) * shot.far * zoom, look.z + Math.cos(angle) * flat)
}

export class Lens {
  on = false
  mode = 0
  side = 0
  ahead = 0
  #world: World
  #saved: View = 'chase'
  #away = false
  #age = 0
  #orbit = 0
  #tilt = 0
  #zoom = 1
  #idle = 9
  #reach = 1
  #fromFov = 50
  #fromEye = new Vector3()
  #fromLook = new Vector3()
  #eye = new Vector3()
  #look = new Vector3()
  #shot: Shot = { angle: 0, lift: 0, far: 10, high: 1.6, lead: 0, fov: 52 }

  constructor(world: World) {
    this.#world = world
  }

  start(rug: Rug) {
    const { rig } = this.#world
    this.on = true
    this.#orbit = this.#tilt = 0
    this.#zoom = this.#reach = 1
    this.#idle = 9
    this.#away = rig.view === 'photo'
    this.#saved = rig.view === 'photo' || rig.view === 'free' ? 'chase' : rig.view
    if (this.#away) return
    rig.view = 'free'
    this.#depart(rug)
  }

  #depart(rug: Rug) {
    const { camera } = this.#world.engine.ctx
    this.#age = 0
    this.#away = false
    this.#fromFov = camera.fov
    camera.getWorldDirection(this.#fromLook).multiplyScalar(9).add(camera.position)
    this.#inside(rug, camera.position, this.#fromEye)
    this.#inside(rug, this.#fromLook, this.#fromLook)
  }

  #inside(rug: Rug, { x, y, z }: Vector3, out: Vector3) {
    const s = Math.sin(rug.yaw)
    const c = Math.cos(rug.yaw)
    const dx = x - rug.x
    const dz = z - rug.z
    out.set(dx * c - dz * s, y - rug.y, dx * s + dz * c)
  }

  #outside(rug: Rug, from: Vector3, out: Vector3) {
    const s = Math.sin(rug.yaw)
    const c = Math.cos(rug.yaw)
    out.set(rug.x + from.x * c + from.z * s, rug.y + from.y, rug.z - from.x * s + from.z * c)
  }

  stop(sudden = false) {
    if (!this.on) return
    this.on = false
    this.side = this.ahead = 0
    const { rig, engine } = this.#world
    if (rig.view !== 'free') return
    const { camera, car } = engine.ctx
    const { fov } = camera
    this.#eye.copy(camera.position)
    camera.getWorldDirection(this.#look).multiplyScalar(10).add(camera.position)
    rig.view = this.#saved
    rig.snap(car)
    if (!sudden) rig.glide(1.2, this.#eye, this.#look, fov)
  }

  update(dt: number, flight: Flight, rug: Rug) {
    if (!this.on) return
    const { rig, engine, physics, input } = this.#world
    const { camera, ground } = engine.ctx
    if (rig.view === 'photo') {
      this.#away = true
      return
    }
    if (rig.view !== 'free') {
      if (!this.#away) this.mode = (this.mode + 1) % VIEWS
      rig.view = 'free'
      this.#orbit = this.#tilt = 0
      this.#depart(rug)
    }
    if (dt <= 0) return
    this.#age += dt
    const { lookX, lookY, zoom } = input
    this.#idle = lookX || lookY ? 0 : this.#idle + dt
    this.#orbit = wrapAngle(this.#orbit + lookX)
    this.#tilt = clamp(this.#tilt - lookY, -0.5, 0.9)
    this.#zoom = clamp(this.#zoom * zoom, 0.62, 1.7)
    if (this.#idle > PATIENCE) {
      this.#orbit += (0 - this.#orbit) * damp(1.1, dt)
      this.#tilt += (0 - this.#tilt) * damp(1.1, dt)
    }
    const { pose, course, way } = flight
    const shot = course.shot(way, pose.yaw, this.#shot)
    if (rig.still || this.mode === 1) {
      shot.angle = pose.yaw + CALM.angle
      shot.lift = CALM.lift
      shot.far = CALM.far
      shot.high = CALM.high
      shot.lead = CALM.lead
      shot.fov = CALM.fov
    }
    const slim = clamp(1.15 / camera.aspect, 1, 2)
    shot.far *= 1 + (slim - 1) * 0.5
    let fov = shot.fov + (slim - 1) * 13
    const eye = this.#eye
    const look = this.#look
    if (this.mode === 2 && !rig.still) {
      const angle = pose.yaw + this.#orbit
      const s = Math.sin(angle)
      const c = Math.cos(angle)
      const down = clamp(this.#tilt - 0.09, -1.1, 0.9)
      eye.set(rug.x + Math.sin(pose.yaw) * PROW.back, rug.y + PROW.up, rug.z + Math.cos(pose.yaw) * PROW.back)
      look.set(eye.x - s * PROW.ahead * Math.cos(down), eye.y + Math.sin(down) * PROW.ahead, eye.z - c * PROW.ahead * Math.cos(down))
      fov = PROW.fov + (slim - 1) * 10
      this.side = this.ahead = 0
    } else {
      frame(pose, shot, this.#orbit, this.#tilt, this.#zoom, eye, look)
      const free = physics.clearance(look, eye, 'camera')
      const reach = clamp(free < 1 ? free - 0.05 : 1, 0.3, 1)
      this.#reach += (reach - this.#reach) * damp(reach < this.#reach ? 16 : 1.8, dt)
      eye.lerpVectors(look, eye, this.#reach)
      const seen = shot.angle + this.#orbit - pose.yaw
      this.side = Math.sin(seen)
      this.ahead = -Math.cos(seen)
    }
    const blend = rig.still ? 1 : ease(0, BLEND, this.#age)
    if (blend < 1) {
      this.#outside(rug, this.#fromEye, camera.position)
      eye.lerpVectors(camera.position, eye, blend)
      this.#outside(rug, this.#fromLook, camera.position)
      look.lerpVectors(camera.position, look, blend)
    }
    eye.y = Math.max(eye.y, Math.max(ground.height(eye.x, eye.z), ground.water(eye.x, eye.z)) + LOW)
    camera.position.copy(eye)
    camera.fov = lerp(this.#fromFov, fov, blend)
    camera.up.set(0, 1, 0)
    camera.lookAt(look)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
}
