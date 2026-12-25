import type { RigidBody } from '@dimforge/rapier3d-compat'
import type { CarState } from '../types.ts'
import { Assists } from './assists.ts'
import { BodyState } from './body.ts'
import { BASE, DROOP, GRAVITY, MASS, RADIUS, SEATS, TRAVEL } from './car.ts'
import { createChassis } from './chassis.ts'
import { Drivetrain, REDLINE } from './drivetrain.ts'
import { approach, clamp, ease, quat, slopeQuat, unit, vec, type Vec } from './math.ts'
import { Steering } from './steering.ts'
import { SURFACES } from './surfaces.ts'
import type { Hull } from './water.ts'
import { Wheel } from './wheel.ts'
import type { Physics, PhysicsPart } from './world.ts'

export interface DriveInput {
  throttle: number
  brake: number
  steer: number
  handbrake: boolean | number
  boost: boolean
}

export interface Spot {
  x: number
  z: number
  y?: number
  yaw?: number
  speed?: number
}

const PART = 1 / 960
const FRONT_DRIVE = 0.42
const BRAKE_FRONT = 1960
const BRAKE_REAR = 1120
const HAND_BRAKE = 4200
const HOLD_BRAKE = 2600
const DRAG = 1.78
const DOWNFORCE = 0.55
const BOOST = 1.6
const PADDLE = 3000
const SCRUB = 60
const PLAY = 0.26
const HANGING = 0.08
const CHURN = 95
const ABYSS = -200

const HULL: Hull = {
  points: new Float32Array(
    [-0.7, 0.7].flatMap((x) => [-1.65, -0.55, 0.55, 1.65].flatMap((z) => [x, 0.66, z, x, 0.96, z]))
  ),
  reach: 0.16,
  volume: 2.05,
  mass: MASS,
  drag: 0.75
}

export class Vehicle implements PhysicsPart {
  readonly physics: Physics
  readonly state: CarState
  readonly wheels: Wheel[] = SEATS.map((seat) => new Wheel(seat))
  readonly drivetrain = new Drivetrain()
  readonly steering = new Steering()
  readonly safe = { x: 0, y: 0, z: 0, yaw: 0 }
  readonly input: DriveInput = { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false }
  drift = 0
  yawRate = 0
  speed = 0
  #body: RigidBody
  #colliders: number[]
  #frame = new BodyState()
  #assists = new Assists()
  #detach: () => void
  #before = new Float64Array(7 + 12)
  #after = new Float64Array(7 + 12)
  #drive = 0
  #brake = 0
  #hand = 0
  #reverse = false
  #pause = 0
  #hold = false
  #resting = false
  #quiet = 0
  #air = 0
  #fall = 0
  #climb = 0
  #wet = 0
  #splashed = -9
  #safeFor = 0
  #point = vec()
  #jolt = vec()
  #limits = new Float64Array(4)
  #loads = new Float64Array(4)
  #shares = new Float64Array(4)
  #flow = new Float64Array(8)
  #sums = new Float64Array(8)
  #ahead = { grip: 1, peak: 0.15 }

  constructor(physics: Physics, state: CarState) {
    this.physics = physics
    this.state = state
    const { body, colliders } = createChassis(physics)
    this.#body = body
    this.#colliders = colliders
    this.#detach = physics.attach(this)
    const { position: p, quaternion: q } = state
    this.respawn({ x: p.x, z: p.z, y: p.y, yaw: Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x)) })
  }

  get body() {
    return this.#body
  }

  get boosting() {
    return this.input.boost && this.#drive > 0.1 && !this.#reverse
  }

  get airTime() {
    return this.#air
  }

  get push() {
    return this.#reverse ? -this.#drive : this.#drive
  }

  setInput(input: Partial<DriveInput>) {
    const own = this.input
    own.throttle = unit(input.throttle ?? own.throttle)
    own.brake = unit(input.brake ?? own.brake)
    own.steer = clamp(input.steer ?? own.steer, -1, 1)
    own.handbrake = unit(Number(input.handbrake ?? own.handbrake))
    own.boost = input.boost ?? own.boost
  }

  respawn({ x, z, y, yaw = 0, speed = 0 }: Spot) {
    const { ground } = this.physics
    const floor = ground.height(x, z)
    const base = Math.max(y ?? floor, floor)
    const turn = quat()
    if (Math.abs(base - floor) < 0.6) slopeQuat(yaw, slopeUnder(this.physics, x, z), turn)
    else slopeQuat(yaw, { x: 0, y: 1, z: 0 }, turn)
    const body = this.#body
    const own = this.#frame
    body.setTranslation({ x, y: base + 0.02, z }, true)
    body.setRotation(turn, true)
    own.read(body)
    body.setLinvel({ x: -own.back.x * speed, y: -own.back.y * speed, z: -own.back.z * speed }, true)
    body.setAngvel(vec(), true)
    this.physics.focus.x = x
    this.physics.focus.y = base
    this.physics.focus.z = z
    for (const wheel of this.wheels) wheel.reset(speed / RADIUS)
    this.drivetrain.reset(speed)
    this.steering.reset()
    this.#assists.reset()
    this.#drive = this.#brake = this.#hand = this.#pause = this.#air = this.#fall = this.#climb = this.#quiet = this.#wet = this.#safeFor = 0
    this.#reverse = this.#resting = false
    this.#hold = Math.abs(speed) < 0.6
    this.safe.x = x
    this.safe.y = base
    this.safe.z = z
    this.safe.yaw = yaw
    this.#keep()
    this.#before.set(this.#after)
    this.frame(1)
  }

  before(dt: number) {
    const body = this.#body
    const asked = this.input.throttle > 0.02 || this.input.brake > 0.02 || Math.abs(this.input.steer) > 0.02
    if (this.#resting) {
      if (!asked && body.isSleeping()) return
      this.#resting = false
      this.#quiet = 0
      body.wakeUp()
    }
    const own = this.#frame
    own.read(body)
    if (!(own.position.y > ABYSS)) return this.respawn(this.safe)
    const { velocity: v, right, up, back, spin } = own
    this.speed = -(v.x * back.x + v.y * back.y + v.z * back.z)
    const sideways = v.x * right.x + v.y * right.y + v.z * right.z
    const pace = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z)
    this.yawRate = spin.x * up.x + spin.y * up.y + spin.z * up.z
    this.drift = pace > 1.5 ? Math.atan2(sideways, Math.max(Math.abs(this.speed), 1)) : 0
    this.#controls(dt)

    let grounded = 0
    let grip = 0
    const ahead = this.#gripAhead()
    this.steering.update(dt, -this.input.steer, this.speed, this.#rearSlide(), ahead.grip, ahead.peak)
    this.wheels[0].steer = this.steering.left
    this.wheels[1].steer = this.steering.right
    for (const wheel of this.wheels) {
      wheel.probe(this.physics, own, body.handle, dt)
      if (!wheel.contact) continue
      grounded++
      grip += SURFACES[wheel.surface].grip
    }
    if (grounded) grip /= grounded
    this.#roll(this.wheels[0], this.wheels[1], 7000)
    this.#roll(this.wheels[2], this.wheels[3], 4500)
    for (const wheel of this.wheels) if (wheel.contact) own.pushAt(wheel.normal.x * wheel.load, wheel.normal.y * wheel.load, wheel.normal.z * wheel.load, wheel.point)

    const block = this.physics.walkers.count ? this.physics.walkers.brace(own, this.speed, MASS) : 0
    this.drivetrain.choose(dt, this.speed, this.#drive, this.#reverse, grounded > 1 || this.#wet > 0.3)
    this.#tyres(dt, block * (this.#reverse ? -1 : 1) > 0 ? 1 - Math.abs(block) : 1)
    const falling = v.y - this.#climb < -0.5 * GRAVITY * dt
    this.#climb = v.y
    this.#air = grounded || !falling ? 0 : this.#air + dt
    if (grounded) this.#landing(own)
    else this.#fall = Math.min(this.#fall, v.y)

    own.push(0, -MASS * GRAVITY, 0)
    const wind = DRAG * pace
    own.push(-v.x * wind, -v.y * wind * 0.4, -v.z * wind)
    if (grounded) own.push(-up.x * DOWNFORCE * pace * pace, -up.y * DOWNFORCE * pace * pace, -up.z * DOWNFORCE * pace * pace)
    this.#swim(own, dt, grounded)
    this.#assists.update(dt, this, own, grounded, grip)
    own.apply(body, dt)
    this.#settle(dt, asked, grounded, pace)
  }

  after(dt: number) {
    this.#before.set(this.#after)
    for (const wheel of this.wheels) wheel.angle += wheel.tyre.spin * dt
    this.#keep()
  }

  frame(alpha: number) {
    const { state } = this
    const a = this.#before
    const b = this.#after
    const flip = a[3] * b[3] + a[4] * b[4] + a[5] * b[5] + a[6] * b[6] < 0 ? -1 : 1
    state.position.set(between(a, b, 0, alpha), between(a, b, 1, alpha), between(a, b, 2, alpha))
    state.quaternion.set(between(a, b, 3, alpha, flip), between(a, b, 4, alpha, flip), between(a, b, 5, alpha, flip), between(a, b, 6, alpha, flip)).normalize()
    state.velocity.copy(this.#body.linvel(this.#point) as never)
    state.forward.set(0, 0, -1).applyQuaternion(state.quaternion)
    state.speed = state.velocity.length()
    state.steer = this.steering.angle
    state.throttle = this.#drive
    state.brake = this.#brake
    state.reverse = this.#reverse
    state.rpm = this.drivetrain.rpm / REDLINE
    state.gear = this.drivetrain.gear
    state.load = this.drivetrain.load
    state.airborne = this.#air > 0.07 && this.#wet < 0.1
    state.boost = this.boosting
    state.submerged = this.#wet
    for (let i = 0; i < 4; i++) {
      const out = state.wheels[i]
      const wheel = this.wheels[i]
      const travel = between(a, b, 7 + i * 3, alpha)
      out.center.set(wheel.seat.x, RADIUS + travel - DROOP, wheel.seat.z).applyQuaternion(state.quaternion).add(state.position)
      out.contactPoint.set(wheel.seat.x, travel - DROOP, wheel.seat.z).applyQuaternion(state.quaternion).add(state.position)
      out.spin = between(a, b, 8 + i * 3, alpha)
      out.steer = between(a, b, 9 + i * 3, alpha)
      out.compression = unit(travel / TRAVEL)
      out.contact = wheel.contact
      out.surface = wheel.surface
      out.slip = wheel.contact ? unit((wheel.tyre.slip - 1) / 1.6) * unit(wheel.tyre.slide / 2.5) : 0
    }
  }

  dispose() {
    this.#detach()
    this.physics.release(this.#colliders)
    this.physics.world.removeRigidBody(this.#body)
  }

  #controls(dt: number) {
    const { throttle, brake, handbrake } = this.input
    const slow = this.speed < 0.7
    if (!this.#reverse && brake > 0.05 && throttle < 0.05 && slow) {
      this.#pause += dt
      if (this.#pause > 0.14 || this.speed < -0.4) this.#reverse = true
    } else if (this.#reverse && throttle > 0.05 && brake < 0.05 && this.speed > -0.7) {
      this.#reverse = false
      this.#pause = 0
    } else if (brake < 0.05) this.#pause = 0
    const go = this.#reverse ? brake : throttle
    const stop = this.#reverse ? throttle : brake
    this.#drive = approach(this.#drive, go, dt * (go > this.#drive ? 7 : 12))
    this.#brake = approach(this.#brake, stop, dt * (stop > this.#brake ? 9 : 14))
    this.#hand += (Number(handbrake) - this.#hand) * ease(30, dt)
    const idle = go < 0.02 && stop < 0.02
    if (!idle && go >= 0.02) this.#hold = false
    else if (idle && Math.abs(this.speed) < 0.6 && Math.abs(this.drift) < 2) this.#hold = true
    else if (this.#hold && Math.abs(this.speed) > 2.5) this.#hold = false
  }

  #rearSlide() {
    const slide = this.drift + (this.yawRate * BASE * 0.5) / Math.max(4, Math.abs(this.speed))
    const free = 0.07
    return Math.abs(slide) < free ? 0 : -(slide - Math.sign(slide) * free) * 0.72
  }

  #gripAhead() {
    const [left, right] = this.wheels
    const one = SURFACES[left.surface]
    const two = SURFACES[right.surface]
    this.#ahead.grip = (one.grip + two.grip) / 2
    this.#ahead.peak = (one.angle + two.angle) / 2
    return this.#ahead
  }

  #roll(left: Wheel, right: Wheel, stiff: number) {
    if (!left.contact && !right.contact) return
    const push = clamp((left.travel - right.travel) * stiff, -2600, 2600)
    if (left.contact) left.load = Math.max(0, left.load + push)
    if (right.contact) right.load = Math.max(0, right.load - push)
  }

  #tyres(dt: number, freedom: number) {
    const own = this.#frame
    const { wheels, drivetrain } = this
    const loads = this.#loads
    const limits = this.#limits
    const flow = this.#flow
    const shares = this.#shares
    const sums = this.#sums.fill(0)
    const hand = this.#hand
    const boost = this.boosting ? BOOST : 1
    const eager = this.#drive * this.steering.effort
    let total = 0
    let whole = 0
    for (let i = 0; i < 4; i++) {
      const wheel = wheels[i]
      const { rest, contact, seat } = wheel
      shares[i] = (seat.front ? FRONT_DRIVE + hand * (1 - FRONT_DRIVE) : (1 - FRONT_DRIVE) * (1 - hand)) * (contact ? 1 : HANGING)
      whole += shares[i]
      loads[i] = contact ? Math.min(wheel.load, rest * 2.3) : 0
      total += loads[i]
      if (!contact) {
        limits[i] = 0
        wheel.tyre.loose()
        continue
      }
      const feel = SURFACES[wheel.surface]
      const strain = 1 - 0.07 * (loads[i] / rest - 1)
      const loose = unit((1.1 - feel.grip) / 0.25) * PLAY + (boost > 1 ? 0.08 : 0)
      limits[i] = loads[i] * feel.grip * strain * (seat.front ? 0.985 : 1.03 - hand * 0.12 - loose * eager)
      flow[i * 2] = wheel.velocity.x * wheel.ahead.x + wheel.velocity.y * wheel.ahead.y + wheel.velocity.z * wheel.ahead.z
      flow[i * 2 + 1] = wheel.velocity.x * wheel.side.x + wheel.velocity.y * wheel.side.y + wheel.velocity.z * wheel.side.z
    }
    const drive = this.#drive * (this.#brake > 0.3 ? 0.2 : 1) * freedom
    const parts = Math.max(1, Math.round(dt / PART))
    const step = dt / parts
    const rolls = Math.abs(this.speed)
    let spin = 0
    for (let n = 0; n < parts; n++) {
      const spinFront = (wheels[0].tyre.spin + wheels[1].tyre.spin) / 2
      const spinRear = (wheels[2].tyre.spin + wheels[3].tyre.spin) / 2
      spin = 0
      for (let i = 0; i < 4; i++) spin += (wheels[i].tyre.spin * shares[i]) / whole
      const torque = drivetrain.torque(spin, drive * (1 - hand * 0.65), boost)
      const slow = drivetrain.braking(spin, this.#drive) / 4
      const link = clamp((spinFront - spinRear) * 55, -800, 800) * (1 - hand)
      for (let i = 0; i < 4; i++) {
        const wheel = wheels[i]
        const { tyre, seat, contact } = wheel
        const mate = wheels[i ^ 1].tyre
        const front = seat.front
        const lock = clamp((mate.spin - tyre.spin) * (front ? 35 : 70), -600, 600)
        const feel = SURFACES[wheel.surface]
        const spinning = tyre.slipX * (this.#reverse ? -1 : 1)
        const spare = contact ? 1 - unit((spinning - 1.25) / 1.1) : 1
        let brake = slow + (front ? BRAKE_FRONT : BRAKE_REAR) * this.#brake * (contact && rolls > 1.2 ? 1 - unit((-tyre.slipX * Math.sign(this.speed) - 1) / 0.5) : 1)
        if (!front) brake += HAND_BRAKE * hand
        if (this.#hold) brake += HOLD_BRAKE
        brake += contact ? feel.roll * loads[i] * RADIUS : 4 + CHURN * this.#wet * Math.abs(tyre.spin)
        if (contact) {
          const vx = flow[i * 2]
          const vy = flow[i * 2 + 1]
          tyre.solve(step, vx, vy, loads[i], limits[i], feel.slip, feel.angle, feel.tail)
          const share = total / (MASS * Math.max(loads[i], 50))
          flow[i * 2] = vx + step * (tyre.fx * share - GRAVITY * wheel.ahead.y)
          flow[i * 2 + 1] = vy + step * (tyre.fy * share - GRAVITY * wheel.side.y)
          sums[i * 2] += tyre.fx
          sums[i * 2 + 1] += tyre.fy
        }
        tyre.turn(step, (torque * shares[i] * spare) / whole + lock + (front ? -link : link) / 2, brake)
      }
    }
    for (let i = 0; i < 4; i++) {
      const wheel = wheels[i]
      if (!wheel.contact) continue
      const fx = sums[i * 2] / parts
      const fy = sums[i * 2 + 1] / parts
      const { ahead, side, point, dynamic } = wheel
      const rise = 0.13
      this.#point.x = point.x + own.up.x * rise
      this.#point.y = point.y + own.up.y * rise
      this.#point.z = point.z + own.up.z * rise
      const x = ahead.x * fx + side.x * fy
      const y = ahead.y * fx + side.y * fy
      const z = ahead.z * fx + side.z * fy
      own.pushAt(x, y, z, this.#point)
      if (dynamic >= 0) this.#react(dynamic, x + wheel.normal.x * wheel.load, y + wheel.normal.y * wheel.load, z + wheel.normal.z * wheel.load, point, dt)
    }
    drivetrain.sound(dt, spin, drive, boost)
  }

  #react(dynamic: number, x: number, y: number, z: number, point: Vec, dt: number) {
    const jolt = this.#jolt
    jolt.x = -x * dt
    jolt.y = -y * dt
    jolt.z = -z * dt
    this.physics.dynamics.bodies[dynamic].applyImpulseAtPoint(jolt, point, true)
  }

  #landing(own: BodyState) {
    const fall = -this.#fall
    this.#fall = 0
    if (fall < 2.2) return
    const { x, y, z } = own.position
    let under = this.wheels[0]
    for (const wheel of this.wheels) if (wheel.contact) under = wheel
    this.physics.impacts.strike(SURFACES[under.surface].impact, unit((fall - 1.5) / 9), x, y, z)
  }

  #swim(own: BodyState, dt: number, grounded: number) {
    const { water } = this.physics
    const level = water.height(own.position.x, own.position.z)
    const depth = level - own.position.y
    if (depth < 0.03 || depth > 60) {
      this.#wet = approach(this.#wet, 0, dt * 3)
      return
    }
    const { velocity: v, back, up } = own
    const wade = unit(depth / 0.5) * unit(depth / 0.2)
    const pace = Math.sqrt(v.x * v.x + v.z * v.z)
    const drag = SCRUB * wade * (4 + pace * 5)
    own.push(-v.x * drag, 0, -v.z * drag)
    const share = water.float(own, HULL)
    if (share > 0.2 && grounded < 3) {
      const way = this.#reverse ? -1 : 1
      const reach = (1 - unit((this.speed * way) / 2.6)) * unit((share - 0.2) * 4)
      const push = PADDLE * this.#drive * way * reach
      own.push(-back.x * push, 0, -back.z * push)
      own.twist(0, -this.input.steer * 2600 * way * unit(0.25 + this.#drive), 0)
      own.twist(-own.spin.x * 1400, -own.spin.y * 1900, -own.spin.z * 1400)
    }
    const now = unit(depth / 1.15)
    const hit = Math.abs(v.y) * 0.8 + pace * 0.5
    if (this.#wet < 0.05 && now >= 0.05 && hit > 1.2 && this.physics.time - this.#splashed > 0.6) {
      this.#splashed = this.physics.time
      this.#point.x = own.position.x - back.x * 1.4
      this.#point.y = level
      this.#point.z = own.position.z - back.z * 1.4
      this.physics.splash(hit / 12, this.#point)
    }
    this.#wet = approach(this.#wet, up.y > 0 ? now : 1, dt * 5)
  }

  #settle(dt: number, asked: boolean, grounded: number, pace: number) {
    const { spin, up, back, position } = this.#frame
    let calm = !asked && grounded === 4 && this.#hold && this.#wet === 0 && pace < 0.02 && Math.abs(spin.x) + Math.abs(spin.y) + Math.abs(spin.z) < 0.02
    for (const wheel of this.wheels) if (wheel.dynamic >= 0) calm = false
    this.#quiet = calm ? this.#quiet + dt : 0
    if (this.#quiet > 0.8) {
      this.#resting = true
      this.#body.sleep()
      this.physics.walkers.relax()
    }
    this.#safeFor = grounded === 4 && up.y > 0.85 && this.#wet < 0.05 ? this.#safeFor + dt : 0
    if (this.#safeFor > 0.7) {
      this.#safeFor = 0
      this.safe.x = position.x
      this.safe.y = position.y
      this.safe.z = position.z
      this.safe.yaw = Math.atan2(back.x, back.z)
    }
    const { focus } = this.physics
    focus.x = position.x
    focus.y = position.y
    focus.z = position.z
  }

  #keep() {
    const b = this.#after
    const { position, rotation } = this.#frame
    this.#body.translation(position)
    this.#body.rotation(rotation)
    b[0] = position.x
    b[1] = position.y
    b[2] = position.z
    b[3] = rotation.x
    b[4] = rotation.y
    b[5] = rotation.z
    b[6] = rotation.w
    for (let i = 0; i < 4; i++) {
      b[7 + i * 3] = this.wheels[i].travel
      b[8 + i * 3] = this.wheels[i].angle
      b[9 + i * 3] = this.wheels[i].steer
    }
  }
}

const between = (a: Float64Array, b: Float64Array, i: number, t: number, sign = 1) => a[i] * sign + (b[i] - a[i] * sign) * t

const slopeUnder = (physics: Physics, x: number, z: number): Vec => {
  const { ground } = physics
  const r = 1.2
  const nx = (ground.height(x - r, z) - ground.height(x + r, z)) / (2 * r)
  const nz = (ground.height(x, z - r) - ground.height(x, z + r)) / (2 * r)
  const length = Math.sqrt(nx * nx + nz * nz + 1)
  return { x: nx / length, y: 1 / length, z: nz / length }
}
