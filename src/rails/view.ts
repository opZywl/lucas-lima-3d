import { MathUtils, Vector3 } from 'three/webgpu'
import type { View } from '../camera/rig'
import type { World } from '../world/world'
import type { Line } from './line'
import { inside, middleOf, outside } from './pose'
import { STEADY, shotAt, swing } from './shots'
import { ENGINE, FLAT, type Train } from './train'

const { clamp, damp, lerp, smootherstep } = MathUtils
const RAD = Math.PI / 180

const BACKWARD: readonly [number, number, number, number] = [150, 168, 266, 286]
const FORWARD: readonly [number, number, number, number] = [568, 582, 634, 650]
const BEHIND = new Vector3(0.1, 3.5, 4.55)
const AHEAD = new Vector3(-0.35, 3.05, -4.35)
const PROW = new Vector3(0, 4.75, -1.95)
const BLEND = 1.5
const PATIENCE = 3.2
const LOW = 1.1
const SOON = 0.55
const SHOWN = 3

export type RideShot = 0 | 1 | 2

const wrapAngle = (angle: number) => angle - Math.PI * 2 * Math.round(angle / (Math.PI * 2))

const within = (s: number, [a, b, c, d]: readonly [number, number, number, number]) => smootherstep(s, a, b) * (1 - smootherstep(s, c, d))

export class RideView {
  on = false
  shot: RideShot = 0
  #world: World
  #train: Train
  #line: Line
  #age = 0
  #away = false
  #saved: View = 'chase'
  #fromEye = new Vector3()
  #fromLook = new Vector3()
  #fromFov = 50
  #eye = new Vector3()
  #look = new Vector3()
  #wish = new Vector3()
  #aim = new Vector3()
  #near = new Vector3()
  #gaze = new Vector3()
  #soonEye = new Vector3()
  #soonLook = new Vector3()
  #orbit = 0
  #tilt = 0
  #zoom = 1
  #idle = 9
  #reach = 1
  #rise = 0
  #fov = 52
  #shape = [0, 0, 0, 0, 0, 0]

  constructor(world: World, train: Train, line: Line) {
    this.#world = world
    this.#train = train
    this.#line = line
  }

  start() {
    const { rig } = this.#world
    this.on = true
    this.#orbit = this.#tilt = this.#rise = 0
    this.#reach = this.#zoom = 1
    this.#idle = 9
    this.#saved = rig.view === 'photo' || rig.view === 'free' ? 'chase' : rig.view
    if (rig.view === 'photo') {
      this.#away = true
      return
    }
    rig.view = 'free'
    this.#depart()
  }

  #depart() {
    const { camera } = this.#world.engine.ctx
    const pose = this.#train.poses[FLAT]
    this.#age = 0
    this.#away = false
    this.#fromFov = camera.fov
    inside(pose, camera.position.x, camera.position.y, camera.position.z, this.#fromEye)
    camera.getWorldDirection(this.#wish).multiplyScalar(10).add(camera.position)
    inside(pose, this.#wish.x, this.#wish.y, this.#wish.z, this.#fromLook)
  }

  stop() {
    if (!this.on) return
    this.on = false
    const { rig, engine } = this.#world
    if (rig.view !== 'free') return
    const { camera, car } = engine.ctx
    const { fov } = camera
    this.#eye.copy(camera.position)
    camera.getWorldDirection(this.#look).multiplyScalar(10).add(camera.position)
    rig.view = this.#saved
    rig.snap(car)
    rig.glide(1.2, this.#eye, this.#look, fov)
  }

  quit() {
    if (!this.on) return
    this.on = false
    const { rig, engine } = this.#world
    if (rig.view !== 'free') return
    rig.view = this.#saved
    rig.snap(engine.ctx.car)
  }

  #swing(x: number, y: number, z: number, yaw: number, eye: Vector3, look: Vector3) {
    const [, angle, lift, far, lead] = this.#shape
    swing(x, y, z, yaw, angle * RAD + this.#orbit, clamp(lift + this.#tilt, -0.05, 1.25), far * this.#zoom, lead, eye, look)
  }

  update(dt: number, nose: number) {
    if (!this.on) return
    const { rig, engine, physics, input } = this.#world
    const { camera, ground } = engine.ctx
    if (rig.view === 'photo') {
      this.#away = true
      return
    }
    if (rig.view !== 'free') {
      if (!this.#away) {
        this.shot = ((this.shot + 1) % SHOWN) as RideShot
        this.#saved = 'chase'
      }
      rig.view = 'free'
      this.#orbit = this.#tilt = 0
      this.#depart()
    }
    if (dt <= 0) return
    this.#age += dt
    const { lookX, lookY, zoom } = input
    this.#idle = lookX || lookY ? 0 : this.#idle + dt
    this.#orbit = wrapAngle(this.#orbit + lookX)
    this.#tilt = clamp(this.#tilt - lookY, -0.45, 0.9)
    this.#zoom = clamp(this.#zoom * zoom, 0.62, 1.7)
    if (this.#idle > PATIENCE) {
      this.#orbit = damp(this.#orbit, 0, 0.9, dt)
      this.#tilt = damp(this.#tilt, 0, 0.9, dt)
    }
    const train = this.#train
    const line = this.#line
    const pose = train.poses[FLAT]
    const s = line.wrap(nose - middleOf(FLAT))
    const still = rig.still
    const shape = shotAt(s, line.long, this.#shape)
    if (still || this.shot === 2) for (let k = 1; k < 6; k++) shape[k] = STEADY[k]
    shape[3] /= clamp(camera.aspect, 0.62, 1)
    const eye = this.#eye
    const look = this.#look
    let fov = shape[5]
    if (this.shot === 1) {
      train.at(ENGINE, PROW, eye)
      line.at(s + middleOf(FLAT) + 13, look, 0, 3.3)
      this.#turn(eye, look)
      fov = 62
    } else {
      const { yaw } = pose
      this.#swing(pose.x, pose.y, pose.z, yaw, eye, look)
      const forward = still || this.shot === 2 ? 0 : within(s, FORWARD)
      const back = Math.max(within(s, BACKWARD), still || this.shot === 2 ? within(s, FORWARD) : 0)
      this.#guard(s, eye, look, dt)
      const close = Math.max(forward, back)
      if (close > 0) {
        const seat = forward > back ? AHEAD : BEHIND
        const face = forward > back ? 1 : -1
        train.at(FLAT, seat, this.#near)
        train.at(FLAT, this.#wish.set(0, forward > back ? 2.35 : 2.55, face * 7), this.#gaze)
        this.#turn(this.#near, this.#gaze)
        const low = close * close
        const high = Math.max(eye.y, this.#near.y + 1.6 * (1 - close))
        eye.x = lerp(eye.x, this.#near.x, close)
        eye.z = lerp(eye.z, this.#near.z, close)
        eye.y = lerp(high, this.#near.y, low * close)
        look.lerp(this.#gaze, close)
        fov = lerp(fov, 68, close)
      }
    }
    this.#fov = this.#age < dt * 1.5 ? fov : damp(this.#fov, fov, 4, dt)
    const blend = still && this.#age > dt * 1.5 ? 1 : smootherstep(this.#age, 0, BLEND)
    if (blend < 1) {
      outside(pose, this.#fromEye.x, this.#fromEye.y, this.#fromEye.z, this.#wish)
      eye.lerpVectors(this.#wish, eye, blend)
      outside(pose, this.#fromLook.x, this.#fromLook.y, this.#fromLook.z, this.#wish)
      look.lerpVectors(this.#wish, look, blend)
    }
    const floor = Math.max(ground.height(eye.x, eye.z), ground.water(eye.x, eye.z)) + LOW
    if (eye.y < floor && (blend < 1 || pose.y < floor)) eye.y = Math.max(eye.y, Math.min(floor, pose.y + 3.3))
    camera.position.copy(eye)
    camera.fov = lerp(this.#fromFov, this.#fov, blend)
    camera.up.set(0, 1, 0)
    camera.lookAt(look)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  #turn(eye: Vector3, look: Vector3) {
    if (!this.#orbit && !this.#tilt) return
    const way = this.#aim.subVectors(look, eye)
    const flat = Math.hypot(way.x, way.z)
    const yaw = Math.atan2(way.x, way.z) + this.#orbit
    const pitch = clamp(Math.atan2(way.y, flat) - this.#tilt, -1.2, 1.2)
    const size = way.length()
    look.set(eye.x + Math.sin(yaw) * Math.cos(pitch) * size, eye.y + Math.sin(pitch) * size, eye.z + Math.cos(yaw) * Math.cos(pitch) * size)
  }

  #guard(s: number, eye: Vector3, look: Vector3, dt: number) {
    const { physics, engine } = this.#world
    const { ground } = engine.ctx
    const { speed } = this.#train
    const soon = this.#line.at(s + speed * SOON, this.#wish)
    this.#swing(soon.x, soon.y, soon.z, this.#line.yaw(s + speed * SOON), this.#soonEye, this.#soonLook)
    const low = (at: Vector3) => Math.max(ground.height(at.x, at.z), ground.water(at.x, at.z)) + LOW + 0.7
    const need = Math.max(0, low(eye) - eye.y, low(this.#soonEye) - this.#soonEye.y)
    this.#rise = damp(this.#rise, need, need > this.#rise ? 7 : 1.6, dt)
    eye.y += this.#rise
    this.#soonEye.y += Math.max(need, this.#rise)
    const free = Math.min(physics.clearance(look, eye, 'camera'), physics.clearance(this.#soonLook, this.#soonEye, 'camera'))
    const reach = clamp(free < 1 ? free - 0.06 : 1, 0.3, 1)
    this.#reach = reach < this.#reach ? damp(this.#reach, reach, 14, dt) : damp(this.#reach, reach, 1.8, dt)
    eye.lerpVectors(look, eye, this.#reach)
  }
}
