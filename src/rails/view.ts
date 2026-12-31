import { MathUtils, Vector3 } from 'three/webgpu'
import type { View } from '../camera/rig'
import type { World } from '../world/world'
import type { Line } from './line'
import type { Halt } from './journey'
import { Orbit, type Free } from './orbit'
import { STEP, type Sight } from './plume'
import { blankPose, inside, middleOf, outside, type Pose } from './pose'
import { STEADY, shotAt, swing, tallness, widen } from './shots'
import { DECK } from './timetable'
import { ENGINE, FLAT, type Train } from './train'

const { clamp, damp, lerp, smootherstep } = MathUtils
const RAD = Math.PI / 180

const BACKWARD: readonly [number, number, number, number] = [150, 168, 266, 286]
const FORWARD: readonly [number, number, number, number] = [568, 582, 634, 650]
const BEHIND = [new Vector3(0.1, 3.5, 4.55), new Vector3(0.1, 4.45, 4.65)] as const
const AHEAD = [new Vector3(-0.35, 3.05, -4.35), new Vector3(-0.2, 4.45, -4.9)] as const
const PROW = new Vector3(0, 4.75, -1.95)
const PATIENCE = 3.2
const LOW = 1.1
const SOON = 0.55
const SHOWN = 3
const HANG = 4.1
const DRIFT = 4.5
const PACE = 0.3
const BACK = 8.6
const MORE = 3.5

export type RideShot = 0 | 1 | 2

const wrapAngle = (angle: number) => angle - Math.PI * 2 * Math.round(angle / (Math.PI * 2))

const within = (s: number, [a, b, c, d]: readonly [number, number, number, number]) => smootherstep(s, a, b) * (1 - smootherstep(s, c, d))

export class RideView {
  on = false
  shot: RideShot = 0
  #world: World
  #train: Train
  #line: Line
  #turning = new Orbit()
  #ground: Pose = blankPose()
  #landing: Halt | null = null
  #leaving = false
  #fresh = false
  #away = false
  #saved: View = 'chase'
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
  #clock = 0
  #reach = 1
  #rise = 0
  #fov = 52
  #shape = [0, 0, 0, 0, 0, 0]
  #later = [0, 0, 0, 0, 0, 0]
  #next: Pose = blankPose()
  #seat = new Vector3()
  #berth = new Vector3()
  #s = 0

  readonly #solid: Free = (from, to) => this.#world.physics.clearance(from, to, 'camera')
  readonly #free: Free = (from, to) => Math.min(this.#solid(from, to), this.#world.rig.veils.clearance(from, to))

  constructor(world: World, train: Train, line: Line) {
    this.#world = world
    this.#train = train
    this.#line = line
  }

  start() {
    const { rig } = this.#world
    this.on = true
    this.#landing = null
    this.#leaving = false
    this.#orbit = this.#tilt = this.#rise = 0
    this.#reach = this.#zoom = 1
    this.#idle = 9
    this.#clock = 0
    this.#saved = rig.view === 'photo' || rig.view === 'free' ? 'chase' : rig.view
    if (rig.view === 'photo') {
      this.#away = true
      return
    }
    rig.view = 'free'
    this.#depart()
  }

  #hold(pose: Pose) {
    const { camera, car } = this.#world.engine.ctx
    const far = clamp(camera.position.distanceTo(car.position), 5, 15)
    camera.getWorldDirection(this.#wish).multiplyScalar(far).add(camera.position)
    this.#turning.begin(pose, camera.position, this.#wish, camera.fov)
    this.#fresh = true
  }

  #depart() {
    this.#away = false
    this.#hold(this.#train.poses[FLAT])
  }

  land(halt: Halt) {
    if (!this.on || this.#landing) return
    this.#landing = halt
    if (this.#world.rig.view === 'free') this.#depart()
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
    this.#follow()
    this.#hold(this.#ground)
    rig.view = this.#saved
    rig.snap(car)
    if (this.#saved === 'hood') rig.glide(1.2, this.#eye, this.#look, fov)
    else this.#leaving = !rig.still
  }

  quit() {
    if (!this.on) return
    this.on = this.#leaving = false
    const { rig, engine } = this.#world
    if (rig.view !== 'free') return
    rig.view = this.#saved
    rig.snap(engine.ctx.car)
  }

  #follow() {
    const { x, y, z } = this.#world.engine.ctx.car.position
    this.#ground.x = x
    this.#ground.y = y
    this.#ground.z = z
  }

  #leave(dt: number) {
    const { rig, engine } = this.#world
    if (!this.#leaving) return
    if (rig.view !== this.#saved || !this.#turning.live) {
      this.#leaving = false
      return
    }
    this.#follow()
    this.#eye.copy(rig.eye)
    this.#look.copy(rig.target)
    this.#turning.mix(this.#ground, this.#eye, this.#look, dt, this.#free)
    this.#aimed(engine.ctx.camera.fov)
  }

  #aimed(fov: number) {
    const { camera } = this.#world.engine.ctx
    camera.position.copy(this.#eye)
    camera.fov = fov
    camera.up.set(0, 1, 0)
    camera.lookAt(this.#look)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  #swing(x: number, y: number, z: number, yaw: number, eye: Vector3, look: Vector3) {
    const [, angle, lift, far, lead] = this.#shape
    swing(x, y, z, yaw, angle * RAD + this.#orbit, clamp(lift + this.#tilt, -0.05, 1.25), far * this.#zoom, lead, eye, look)
  }

  #lodge(s: number, out: Vector3) {
    const { aspect } = this.#world.engine.ctx.camera
    const steady = this.#world.rig.still || this.shot === 2
    const shape = shotAt(s, this.#line.long, this.#later)
    if (steady) for (let k = 1; k < 6; k++) shape[k] = STEADY[k]
    const far = widen(shape[3], shape[1], aspect) * this.#zoom
    const angle = shape[1] * RAD + this.#orbit
    const lift = clamp(shape[2] + this.#tilt, -0.05, 1.25)
    const flat = Math.cos(lift) * far
    out.set(Math.sin(angle) * flat, DECK + 0.85 + far * 0.15 + Math.sin(lift) * far, Math.cos(angle) * flat - shape[4])
    const ahead = within(s, FORWARD)
    const back = within(s, BACKWARD)
    const close = Math.max(ahead, back)
    if (!close) return out
    const [seat, stool] = ahead > back && !steady ? AHEAD : BEHIND
    return out.lerp(this.#wish.lerpVectors(seat, stool, tallness(aspect)), close)
  }

  forecast({ lens, car }: Sight) {
    const { x, y, z } = this.#world.engine.ctx.camera.position
    const { poses, speed } = this.#train
    const line = this.#line
    const next = this.#next
    const fixed = this.shot === 1 || this.#landing !== null
    const seat = this.#seat
    inside(poses[FLAT], x, y, z, seat)
    if (!fixed) seat.sub(this.#lodge(this.#s, this.#berth))
    for (let i = 0; i < lens.length; i++) {
      const s = line.wrap(this.#s + speed * STEP * (i + 1))
      line.at(s, next)
      next.yaw = line.yaw(s)
      const berth = fixed ? this.#berth.copy(seat) : this.#lodge(s, this.#berth).add(seat)
      outside(next, berth.x, berth.y, berth.z, lens[i])
      outside(next, 0, 2.3, 0, car[i])
    }
  }

  update(dt: number, nose: number) {
    if (!this.on) return this.#leave(dt)
    const { rig, engine, input } = this.#world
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
    const s = (this.#s = line.wrap(nose - middleOf(FLAT)))
    const still = rig.still
    const shape = shotAt(s, line.long, this.#shape)
    if (still || this.shot === 2) for (let k = 1; k < 6; k++) shape[k] = STEADY[k]
    this.#clock += dt
    if (!still) shape[1] += Math.sin(this.#clock * PACE) * DRIFT * (1 - clamp(train.speed / 5, 0, 1))
    shape[3] = widen(shape[3], shape[1], camera.aspect)
    const tall = tallness(camera.aspect)
    const eye = this.#eye
    const look = this.#look
    let fov = shape[5]
    if (this.#landing) {
      const { x, y, z, yaw } = this.#landing
      const back = BACK + tall * MORE
      eye.set(x + Math.sin(yaw) * back, y + HANG, z + Math.cos(yaw) * back)
      look.set(x - Math.sin(yaw), y + 1.6, z - Math.cos(yaw))
      fov = 52
    } else if (this.shot === 1) {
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
        const [seat, stool] = forward > back ? AHEAD : BEHIND
        const face = forward > back ? 1 : -1
        train.at(FLAT, this.#wish.lerpVectors(seat, stool, tall), this.#near)
        train.at(FLAT, this.#wish.set(0, (forward > back ? 2.35 : 2.55) + tall * 0.35, face * 7), this.#gaze)
        this.#turn(this.#near, this.#gaze)
        const low = close * close
        const high = Math.max(eye.y, this.#near.y + 1.6 * (1 - close))
        eye.x = lerp(eye.x, this.#near.x, close)
        eye.z = lerp(eye.z, this.#near.z, close)
        eye.y = lerp(high, this.#near.y, low * close)
        look.lerp(this.#gaze, close)
        fov = lerp(fov, 68 + tall * 16, close)
      }
    }
    this.#fov = this.#fresh ? fov : damp(this.#fov, fov, 4, dt)
    this.#fresh = false
    let blend = 1
    const turning = this.#turning
    if (still) turning.end()
    else if (turning.live) {
      blend = turning.mix(pose, eye, look, dt, this.#free)
      fov = lerp(turning.fov, this.#fov, blend)
    } else fov = this.#fov
    const floor = Math.max(ground.height(eye.x, eye.z), ground.water(eye.x, eye.z)) + LOW
    if (eye.y < floor && (blend < 1 || pose.y < floor)) eye.y = Math.max(eye.y, Math.min(floor, pose.y + 3.3))
    this.#aimed(still ? this.#fov : fov)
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
    const { ground } = this.#world.engine.ctx
    const { speed } = this.#train
    const soon = this.#line.at(s + speed * SOON, this.#wish)
    this.#swing(soon.x, soon.y, soon.z, this.#line.yaw(s + speed * SOON), this.#soonEye, this.#soonLook)
    const low = (at: Vector3) => Math.max(ground.height(at.x, at.z), ground.water(at.x, at.z)) + LOW + 0.7
    const need = Math.max(0, low(eye) - eye.y, low(this.#soonEye) - this.#soonEye.y)
    this.#rise = damp(this.#rise, need, need > this.#rise ? 7 : 1.6, dt)
    eye.y += this.#rise
    this.#soonEye.y += Math.max(need, this.#rise)
    const see = this.#orbit || this.#tilt || this.#zoom !== 1 ? this.#free : this.#solid
    const free = Math.min(see(look, eye), see(this.#soonLook, this.#soonEye))
    const reach = clamp(free < 1 ? free - 0.06 : 1, 0.3, 1)
    this.#reach = reach < this.#reach ? damp(this.#reach, reach, 14, dt) : damp(this.#reach, reach, 1.8, dt)
    eye.lerpVectors(look, eye, this.#reach)
  }
}
