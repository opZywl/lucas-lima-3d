import type { RigidBody } from '@dimforge/rapier3d-compat'
import { tempo } from '../core/tempo.ts'
import type { CarState, GameEvents } from '../types.ts'
import { BodyState } from './body.ts'
import { Boat, type Helm } from './boat.ts'
import { GRAVITY, HALF, MASS, MIDDLE, RADIUS, SEATS } from './car.ts'
import { createChassis } from './chassis.ts'
import { Damage } from './damage.ts'
import { Drivetrain, REDLINE } from './drivetrain.ts'
import { Escape } from './escape.ts'
import { FIXED, GROUPS } from './groups.ts'
import { Legs } from './legs.ts'
import { approach, clamp, ease, mix, quat, slopeQuat, unit, vec, type Quat, type Vec } from './math.ts'
import { PACE } from './pace.ts'
import { Squash } from './squash.ts'
import { Stunts } from './stunts.ts'
import { SURFACES } from './surfaces.ts'
import { Tyres, type Pedals } from './tyres.ts'
import type { Hull } from './water.ts'
import { Wheel } from './wheel.ts'
import type { Physics, PhysicsPart } from './world.ts'

declare module '../types.ts' {
  interface CarState {
    damage?: number
    wrecked?: boolean
    squash?: Vec
  }
}

export interface DriveInput {
  throttle: number
  brake: number
  steer: number
  handbrake: boolean | number
  boost: boolean
  hop?: boolean | number
  lift?: ArrayLike<number>
}

export interface Spot {
  x: number
  z: number
  y?: number
  yaw?: number
  speed?: number
  afloat?: boolean
}

const PULL = 8.2
const KNEE = 6.5
const BOOST_PULL = 13
const BOOST_KNEE = 17.5
const SOFTEN = 1.2
const WIND = 0.083
const BRAKE_HAND = 22
const BRAKE_BACK = 13
const BRAKE_IDLE = 3.4
const BRAKE_HOLD = 60
const TURN = 0.5
const TURN_FAST = 0.36
const TURN_AT = 48
const SLIDE = 0.62
const LOOSE_FROM = 2
const DIVE = 0.42
const PLUNGE = 1
const TIRED = 9
const SWIVEL = 1.7
const GRAB = 0.7
const TAIL_SLOW = 0.9
const TAIL_FAST = 0.3
const LEAN = 0.32
const TIP = 16
const NOD = 15
const SOMERSAULT = 17.5
const SAIL = 6.4
const DRIFT = 0.82
const CARRY = 0.97
const BEND = 3.6
const TUMBLE = 7.6
const GUIDE = 24
const FALL = 60
const TOUCH = 0.12
const HONK = 0.1
const OVER = 0.4
const TURTLE = 1.5
const HELPED = 0.35
const LEAP = 6
const RETRY = 0.8
const WEDGED = 0.5
const MERCY = 0.7
const SUNK = 0.15
const DEEP = 8
const SLIPPERY = 0.72
const SHEER = 0.5
const LOOK = 6
const REACH = 4
const WILD = 0.55
const NARROW = 0.8
const JOURNEY = 60
const DRIVEN = 4
const ASLANT = 0.72
const HALTED = 1.2
const WAFT = 28
const WRECKED = 2.1
const WRECK_DRIFT = 1.4
const SLOW_FROM = 3.6
const PADDLE = 22000
const PADDLE_PACE = 4.2
const CUSHION = 0.35
const LEAP_WET = 5
const SCRUB = 26
const ABYSS = -200
const SHOVE = 14
const WHIRL = 13
const SPRINGY = 0.34
const HIT_FROM = 1.7
const HIT_WINDOW = 0.03
const CRASH_FROM = 7
const POSE = 10
const SEEN = POSE + 12

const HULL: Hull = {
  points: new Float32Array([-0.7, 0.7].flatMap((x) => [-1.65, -0.55, 0.55, 1.65].flatMap((z) => [x, 0.66, z, x, 0.96, z]))),
  reach: 0.16,
  volume: 2.05,
  mass: MASS,
  drag: 0.75
}

const TAU = Math.PI * 2
const ALL = 0xffff
const FLAT = 0.75
const TILTED = 0.5
const BRACED = 0.4
const PATIENCE = 0.12
const YIELD = 0.22
const INSIST = 0.75
const FLOP = -14
const HOLLOW = { x: 0.8, y: 0.13, z: 1.88 }
const HOLLOW_AT = 0.67
const DOWN = vec(0, -1, 0)

const calmly = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

export interface Ride {
  readonly tour?: boolean
  readonly hang: boolean
  readonly leave: Vec
  carry(real: number, position: Vec, rotation: Quat): boolean
}

export class Vehicle implements PhysicsPart {
  readonly physics: Physics
  readonly state: CarState
  readonly wheels: Wheel[] = SEATS.map((seat) => new Wheel(seat))
  readonly drivetrain = new Drivetrain()
  readonly safe = { x: 0, y: 0, z: 0, yaw: 0 }
  readonly input: Required<DriveInput> & { lift: Float32Array } = { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, hop: 0, lift: new Float32Array(4) }
  calm = calmly()
  drift = 0
  yawRate = 0
  speed = 0
  stuck = 0
  #body: RigidBody
  #colliders: number[]
  #shells: number[]
  #low: number[]
  #flat = true
  #braced = 0
  #ghost = false
  #frame = new BodyState()
  #tyres = new Tyres()
  #damage = new Damage()
  #squash = new Squash()
  #stunts = new Stunts()
  #escape = new Escape()
  #legs = new Legs()
  #boat: Boat
  #ride: Ride | null = null
  #detach: () => void
  #deaf: () => void
  #hands: Helm = { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false }
  #pedals: Pedals = { pull: 0, brake: 0, hard: false, slide: 0, free: 0, grip: 1 }
  #before = new Float64Array(SEEN)
  #after = new Float64Array(SEEN)
  #lean = quat()
  #whole = quat()
  #turned = quat()
  #roll = 0
  #pitch = 0
  #turn = 0
  #drive = 0
  #brake = 0
  #slide = 0
  #held = false
  #charge = 0
  #pulled = 0
  #nosing = false
  #reverse = false
  #resting = false
  #sailing = false
  #quiet = 0
  #air = 0
  #touching = 0
  #settling = 0
  #loose = 0
  #fall = 0
  #wet = 0
  #splashed = -9
  #safeFor = 0
  #over = 0
  #lying = 0
  #home = false
  #polite = false
  #abroad = false
  #eager = 0
  #sinks = 0
  #turns = 0
  #mercy = 0
  #mark = vec()
  #wreck = 0
  #immune = 0
  #hopping = false
  #leaping = false
  #lifted = false
  #honk = 0
  #honked = 0
  #dice = 7
  #expected = vec()
  #found = vec()
  #blow = vec()
  #came = vec()
  #blowing = 0
  #blown = 0
  #hushed = 0
  #point = vec()
  #floor = vec(0, 1, 0)
  #ground = vec(0, 1, 0)
  #jolt = vec()
  #ray = vec()
  #turning = vec()
  #crash: GameEvents['crash']
  #wreckage: GameEvents['wreck']
  #turtle: GameEvents['turtle'] = { seconds: 0 }
  #news = { hop: false, lift: 0, crash: false, wreck: false, turtle: false, fixed: false, lost: false, back: false }

  constructor(physics: Physics, state: CarState) {
    this.physics = physics
    this.state = state
    const { body, colliders, low } = createChassis(physics)
    this.#body = body
    this.#colliders = colliders
    this.#shells = colliders.map((handle) => physics.world.colliders.get(handle)!.collisionGroups())
    this.#low = low
    this.#boat = new Boat(physics, body)
    this.#dress()
    this.#crash = { force: 0, speed: 0, position: state.position.clone() }
    this.#wreckage = { position: state.position.clone() }
    this.#detach = physics.attach(this)
    this.#deaf = physics.events.on('horn', () => this.#toot())
    const { position: p, quaternion: q } = state
    this.respawn({ x: p.x, z: p.z, y: p.y, yaw: Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x)) })
    this.#escape.forget()
  }

  get body() {
    return this.#body
  }

  get boosting() {
    return this.input.boost && this.#drive > 0.1 && this.#wreck <= 0
  }

  get airTime() {
    return this.#air
  }

  get damage() {
    return this.#damage.value
  }

  get wrecked() {
    return this.#wreck > 0
  }

  get shape(): Vec {
    return this.#squash.shape
  }

  get flips() {
    return this.#stunts
  }

  get ride() {
    return this.#ride
  }

  spare(seconds: number) {
    this.#mercy = Math.max(this.#mercy, seconds)
  }

  carry(ride: Ride | null) {
    if (ride && this.#wreck > 0) return false
    const { R } = this.physics
    const body = this.#body
    this.#ride = ride
    this.#resting = false
    this.#turn = this.#drive = this.#brake = this.#slide = this.#air = this.#fall = this.#quiet = this.#safeFor = this.#over = this.stuck = 0
    this.#settling = this.#blowing = 0
    this.#stunts.reset()
    this.#legs.rest()
    body.setBodyType(ride ? R.RigidBodyType.KinematicPositionBased : R.RigidBodyType.Dynamic, true)
    return true
  }

  setInput(input: Partial<DriveInput>) {
    const own = this.input
    own.throttle = unit(input.throttle ?? own.throttle)
    own.brake = unit(input.brake ?? own.brake)
    own.steer = clamp(input.steer ?? own.steer, -1, 1)
    own.handbrake = unit(Number(input.handbrake ?? own.handbrake))
    own.boost = input.boost ?? own.boost
    own.hop = unit(Number(input.hop ?? 0))
    for (let i = 0; i < 4; i++) own.lift[i] = input.lift?.[i] ?? 0
  }

  respawn(spot: Spot) {
    if (spot === this.safe && !this.#home) Object.assign(this.safe, this.#escape.refuge(this.physics, this.#frame.position, this.safe, this.#body.handle))
    this.#home = spot === this.safe
    const { x, z, y, yaw = 0, speed = 0, afloat = false } = spot
    if (!this.#home && !afloat && !(Math.hypot(x - this.safe.x, z - this.safe.z) < JOURNEY)) this.#escape.forget()
    const { ground } = this.physics
    const floor = ground.height(x, z)
    const base = Math.max(y ?? floor, floor)
    const turn = quat()
    if (Math.abs(base - floor) < 0.6) slopeQuat(yaw, slopeUnder(this.physics, x, z), turn)
    else slopeQuat(yaw, { x: 0, y: 1, z: 0 }, turn)
    const body = this.#body
    const own = this.#frame
    const pace = speed / PACE
    if (this.#ride) this.carry(null)
    body.setTranslation({ x, y: base + 0.02, z }, true)
    body.setRotation(turn, true)
    own.read(body)
    body.setLinvel({ x: -own.back.x * pace, y: -own.back.y * pace, z: -own.back.z * pace }, true)
    body.setAngvel(vec(), true)
    this.physics.focus.x = x
    this.physics.focus.y = base
    this.physics.focus.z = z
    this.physics.attend()
    for (const wheel of this.wheels) wheel.reset(pace / RADIUS)
    this.#legs.rest()
    this.#boat.reset(afloat)
    this.#braced = 0
    this.drivetrain.reset(speed)
    this.#squash.reset()
    this.#stunts.reset()
    this.#damage.reset()
    this.#turn = this.#drive = this.#brake = this.#slide = this.#air = this.#fall = this.#quiet = this.#wet = this.#safeFor = this.#over = this.#roll = this.#pitch = 0
    if (this.#wreck > 0) {
      this.#news.fixed = true
      this.#haunt(false)
    }
    this.#wreck = this.#touching = this.#loose = this.#settling = this.#honk = this.#blowing = this.#hushed = this.#immune = this.stuck = 0
    this.#blow.x = this.#blow.y = this.#blow.z = 0
    this.#reverse = this.#resting = this.#sailing = false
    this.#abroad = afloat
    if (!afloat) Object.assign(this.safe, { x, y: base, z, yaw })
    this.#turns = 0
    this.#news.lost = false
    this.#escape.keep(x, base, z, yaw, afloat)
    this.#keep()
    this.#escape.reset(own.position)
    body.linvel(this.#expected)
    this.#before.set(this.#after)
    this.frame(1, 0)
  }

  blast(at: Vec, radius: number, power: number) {
    if (this.#immune > 0 || this.#ride) return
    const own = this.#frame
    own.read(this.#body)
    const { position, velocity, spin, up } = own
    let x = position.x - at.x
    let z = position.z - at.z
    const away = Math.sqrt(x * x + z * z)
    const near = Math.min(1.4, radius * 0.3)
    const faded = unit((radius - away) / (radius - near))
    if (faded <= 0 || Math.abs(position.y - at.y) > radius) return
    if (away < 0.05) {
      x = own.back.x
      z = own.back.z
    } else {
      x /= away
      z /= away
    }
    const kick = faded * power
    const lift = kick * 0.894
    const push = kick * 0.447
    this.#body.wakeUp()
    this.#resting = false
    velocity.x += x * push
    velocity.z += z * push
    velocity.y = Math.max(velocity.y, 0) + lift
    const height = Math.max(0, position.y - this.physics.ground.height(position.x, position.z))
    const flight = (velocity.y + Math.sqrt(velocity.y * velocity.y + 2 * GRAVITY * height)) / GRAVITY
    const natural = push * 0.9
    const turns = natural * flight > 2.6 ? Math.max(1, Math.round((natural * flight) / (Math.PI * 2))) : 0
    const rate = turns ? (turns * Math.PI * 2) / flight : natural * 0.35
    const upright = up.y > 0.2 ? 1 : 0.6
    spin.x = z * rate * upright + spin.x * 0.2
    spin.y *= 0.5
    spin.z = -x * rate * upright + spin.z * 0.2
    this.#loose = 0.25
    this.#settling = 0
    this.#body.setLinvel(velocity, true)
    this.#body.setAngvel(spin, true)
    this.#squash.press(-kick * 0.5)
    if (this.#wreck <= 0) this.#hurt(() => this.#damage.blast(kick))
    if (kick > SLOW_FROM && !this.calm) tempo.slow(0.25, 1.1, 0.12, 0.5)
  }

  before(dt: number) {
    const body = this.#body
    const { input, wheels, physics } = this
    const real = dt / PACE
    if (this.#ride) return this.#hoist(this.#ride, real, dt)
    const asked = input.throttle > 0.02 || input.brake > 0.02 || Math.abs(input.steer) > 0.02 || Number(input.hop) > 0.5 || this.#honk > 0 || input.lift.some(Boolean)
    if (this.#resting) {
      if (!asked && body.isSleeping()) return
      this.#resting = false
      this.#quiet = 0
      body.wakeUp()
    }
    const own = this.#frame
    own.read(body)
    this.#home = false
    const { velocity: v, right, up, back, spin } = own
    if (v.y < FLOP || (this.#braced > 0 && this.#touching > 0)) this.#braced = BRACED
    else this.#braced -= real
    const flat = this.#braced <= 0 && this.#wreck <= 0 && up.y > (this.#flat ? TILTED : FLAT)
    if (flat !== this.#flat) {
      this.#flat = flat
      this.#dress()
    }
    if (!(own.position.y > ABYSS && Number.isFinite(v.x + v.y + v.z + spin.x + spin.y + spin.z))) return this.#fetch()
    if (this.#sunk(own)) return
    const along = -(v.x * back.x + v.y * back.y + v.z * back.z)
    const sideways = v.x * right.x + v.y * right.y + v.z * right.z
    const pace = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z)
    this.speed = along * PACE
    this.yawRate = (spin.x * up.x + spin.y * up.y + spin.z * up.z) * PACE
    this.drift = pace * PACE > 1.5 ? Math.atan2(sideways, Math.max(Math.abs(along), 0.4)) : 0

    this.#stance(real)
    let grounded = 0
    let grip = 0
    let firm = 0
    this.#steer(dt, pace)
    const boat = this.#boat
    const afloat = this.#wreck <= 0 && boat.sense(own, real, this.#air, wheels.filter(({ contact }) => contact).length)
    this.#legs.step(physics, own, along, real, !afloat && flat && this.#air < 0.1 && this.#wreck <= 0, body.handle)
    for (const wheel of wheels) {
      wheel.stretch = this.#legs.reach
      if (afloat) {
        wheel.contact = false
        wheel.load = 0
        continue
      }
      wheel.probe(physics, own, body.handle)
      if (!wheel.contact) continue
      grounded++
      grip += 1
      firm += SURFACES[wheel.surface].pace
    }
    if (grounded) firm /= grip
    else firm = 1
    this.#controls(real, along, pace, firm, grounded)

    v.y -= GRAVITY * dt
    v.x -= v.x * WIND * dt
    v.y -= v.y * WIND * dt
    v.z -= v.z * WIND * dt
    for (const wheel of wheels) {
      if (!wheel.contact) continue
      const push = wheel.load * dt
      const { normal, point } = wheel
      own.hit(normal.x * push, normal.y * push, normal.z * push, point.x - own.centre.x, point.y - own.centre.y, point.z - own.centre.z)
    }
    const manners = input.boost ? 0 : 1 - unit((this.#eager - PATIENCE) / YIELD)
    const block = physics.walkers.count && this.#wreck <= 0 ? physics.walkers.brace(own, along, MASS * manners) : 0
    const facing = Math.abs(block) > 0.2 && block * this.#pedals.pull > 0
    this.#eager = facing && Math.max(input.throttle, input.brake) > INSIST ? Math.min(PATIENCE + YIELD, this.#eager + real) : Math.max(0, this.#eager - real)
    this.#polite = Math.abs(block) * manners > 0.2
    if (block * this.#pedals.pull > 0) this.#pedals.pull *= 1 - Math.abs(block) * manners
    if (grounded) {
      const x = v.x
      const z = v.z
      this.#tyres.solve(own, wheels, this.#pedals, dt)
      this.#carve(own, x, z, dt)
      this.#level(dt)
      this.#steady(own, pace, grounded, dt)
      if (this.#settling > 0) this.#catch(own, dt)
      this.#settling -= real
    }
    for (const wheel of wheels) this.#follow(wheel, own, dt)

    this.#touching = Math.max(0, this.#touching - real)
    this.#loose = Math.max(0, this.#loose - real)
    const swimming = boat.ring > 0.4 && boat.share > 0.03
    if (grounded || this.#touching > 0 || swimming) {
      if (this.#air > 0 && grounded) this.#landing(own)
      if (this.#air > 0.05) {
        this.#sailing = false
        this.#settling = 0.3
      }
      this.#air = 0
      this.#fall = 0
      if (grounded) this.#sinks = 0
    } else {
      this.#air += real
      this.#fall = Math.min(this.#fall, v.y)
      this.#fly(own, dt)
    }
    if (boat.ring > 0) boat.step(own, this.#helm(), dt, this.#leaping, this.#touching > 0)
    this.#swim(own, dt, grounded, along)
    if (this.#wreck > 0) this.#stunts.reset()
    else this.#stunts.step(own, swimming ? 4 : grounded, dt)
    this.#mercy = Math.max(0, this.#mercy - real)
    if (!swimming) this.#right(own, real)
    this.#free(own, real, grounded, pace * PACE, swimming)
    spin.x -= spin.x * 0.1 * dt
    spin.y -= spin.y * 0.1 * dt
    spin.z -= spin.z * 0.1 * dt
    body.setLinvel(v, true)
    body.setAngvel(spin, true)
    own.apply(body, dt)
    body.linvel(this.#expected)
    this.#settle(real, asked, grounded, pace)
  }

  after(dt: number) {
    this.#before.set(this.#after)
    const body = this.#body
    if (!this.#resting && !this.#ride) this.#feel(body, dt / PACE)
    this.#keep()
  }

  frame(alpha: number, dt: number) {
    const { state } = this
    const a = this.#before
    const b = this.#after
    const whole = this.#whole
    const flip = a[3] * b[3] + a[4] * b[4] + a[5] * b[5] + a[6] * b[6] < 0 ? -1 : 1
    state.position.set(between(a, b, 0, alpha), between(a, b, 1, alpha), between(a, b, 2, alpha))
    state.velocity.set(between(a, b, 7, alpha), between(a, b, 8, alpha), between(a, b, 9, alpha))
    state.quaternion.set(between(a, b, 3, alpha, flip), between(a, b, 4, alpha, flip), between(a, b, 5, alpha, flip), between(a, b, 6, alpha, flip)).normalize()
    state.forward.set(0, 0, -1).applyQuaternion(state.quaternion)
    state.speed = state.velocity.length()
    state.steer = this.#turn
    state.throttle = this.#drive
    state.brake = this.#brake
    state.reverse = this.#reverse
    state.rpm = this.drivetrain.rpm / REDLINE
    state.gear = this.drivetrain.gear
    state.load = this.drivetrain.load
    state.airborne = this.#air > 0.07 && this.#wet < 0.1 && this.#wreck <= 0
    state.boost = this.boosting
    state.submerged = this.#wet
    state.afloat = this.#boat.afloat
    state.damage = this.#damage.value
    state.wrecked = this.#wreck > 0
    state.squash = this.#squash.shape
    for (let i = 0; i < 4; i++) {
      const out = state.wheels[i]
      const wheel = this.wheels[i]
      const drop = between(a, b, POSE + i * 3, alpha)
      out.center.set(wheel.seat.x, RADIUS - drop, wheel.seat.z).applyQuaternion(state.quaternion).add(state.position)
      out.contactPoint.set(wheel.seat.x, -drop, wheel.seat.z).applyQuaternion(state.quaternion).add(state.position)
      out.spin = between(a, b, POSE + 1 + i * 3, alpha)
      out.steer = between(a, b, POSE + 2 + i * 3, alpha)
      out.compression = unit((0.265 - drop) / 0.5)
      out.contact = wheel.contact
      out.surface = wheel.surface
      out.slip = wheel.slip
    }
    if (dt <= 0) return
    this.#sway(dt)
    whole.x = state.quaternion.x
    whole.y = state.quaternion.y
    whole.z = state.quaternion.z
    whole.w = state.quaternion.w
    multiply(whole, this.#lean, whole)
    state.quaternion.set(whole.x, whole.y, whole.z, whole.w)
    this.#squash.step(dt)
    this.#damage.heal(dt)
    this.#immune = Math.max(0, this.#immune - dt)
    this.#hushed = Math.max(0, this.#hushed - dt)
    this.#stranded(dt)
    this.#tell(dt)
  }

  dispose() {
    this.#detach()
    this.#deaf()
    this.physics.release([...this.#colliders, ...this.#boat.colliders])
    this.physics.world.removeRigidBody(this.#body)
  }

  #hoist(ride: Ride, real: number, dt: number) {
    const body = this.#body
    const own = this.#frame
    own.read(body)
    const { position, rotation, velocity } = own
    const { focus, water } = this.physics
    this.#boat.sense(own, real, 0, 0)
    this.#wet = approach(this.#wet, water.height(position.x, position.z) - position.y > 0.03 ? this.#wet : 0, real * 3)
    this.speed = this.drift = this.yawRate = 0
    this.drivetrain.sound(real, 0, 0, 1)
    for (const wheel of this.wheels) {
      wheel.load = wheel.slip = wheel.steer = 0
      wheel.whirl *= 1 - Math.min(1, real * 1.2)
      wheel.angle += wheel.whirl * dt
      if (!ride.hang) continue
      wheel.stretch = 0
      wheel.stance = 'low'
      wheel.contact = false
      wheel.hang(dt)
    }
    const going = ride.carry(real, position, rotation)
    focus.x = position.x
    focus.y = position.y
    focus.z = position.z
    if (going) {
      body.setNextKinematicTranslation(position)
      body.setNextKinematicRotation(rotation)
      return
    }
    this.carry(null)
    velocity.x = ride.leave.x / PACE
    velocity.y = ride.leave.y / PACE
    velocity.z = ride.leave.z / PACE
    body.setTranslation(position, true)
    body.setRotation(rotation, true)
    body.setLinvel(velocity, true)
    body.setAngvel(vec(), true)
    body.linvel(this.#expected)
    this.#mercy = MERCY
  }

  #toot() {
    if (this.#wreck > 0) return
    this.#dice = (this.#dice * 16807) % 2147483647
    this.#honked = this.#dice % 4
    this.#honk = HONK
  }

  #stance(real: number) {
    const { input, wheels } = this
    const free = this.#wreck <= 0
    const hop = free && Number(input.hop) > 0.5
    this.#honk = Math.max(0, this.#honk - real)
    const [a, b, c, d] = input.lift
    const lifted = a > 0.5 === c > 0.5 && b > 0.5 === d > 0.5 && a > 0.5 !== b > 0.5 ? 'side' : 'mid'
    let raised = 0
    for (let i = 0; i < 4; i++) {
      const up = free && input.lift[i] > 0.5
      if (up) raised++
      wheels[i].stance = hop ? 'high' : up ? lifted : this.#honk > 0 && this.#honked === i ? 'mid' : 'low'
    }
    if (hop && !this.#hopping) {
      this.#leaping = this.#wet > 0.3 || this.#boat.share > 0.12
      if (this.#air === 0 && this.#over === 0) {
        this.#news.hop = true
        this.#squash.press(1.3)
      } else if (this.#over > HELPED) this.#over = Infinity
    }
    this.#hopping = hop
    if (raised > 0 !== this.#lifted) {
      this.#lifted = raised > 0
      this.#news.lift = raised ? 1 : -1
    }
  }

  #steer(dt: number, pace: number) {
    const reach = TURN * mix(1, TURN_FAST, Math.sqrt(unit(pace / TURN_AT)))
    const wanted = this.#wreck > 0 ? 0 : -this.input.steer * reach
    this.#turn += (wanted - this.#turn) * ease(18, dt)
    this.wheels[0].steer = this.wheels[1].steer = this.#turn
  }

  #controls(real: number, along: number, pace: number, firm: number, grounded: number) {
    const { input } = this
    const pedals = this.#pedals
    const free = this.#wreck <= 0
    const hand = free ? Number(input.handbrake) : 0
    const throttle = free ? input.throttle : 0
    const back = free ? input.brake : 0
    let go = throttle - back
    let stop = 0
    let pressed = 0
    const turning = Math.abs(input.steer) > 0.12 && pace > LOOSE_FROM && grounded > 1
    const sliding = hand > 0.1 && (turning || (throttle > 0.1 && pace > LOOSE_FROM && grounded > 1 && Math.abs(this.drift) > 0.17))
    this.#slide = approach(this.#slide, sliding ? hand : 0, real * (sliding ? 14 : 3.6))
    const held = hand > 0.5 && !sliding
    if (hand > 0.5 && this.#pulled <= 0.5) this.#charge = pace
    else if (pace < 1.5) this.#charge = Math.max(0, this.#charge - TIRED * real * PACE)
    this.#held = held
    this.#pulled = hand
    if (hand > 0.1) {
      pressed = hand
      stop = BRAKE_HAND * hand
      go = sliding ? throttle : 0
    } else if (Math.abs(along) > 0.6 && go * along < 0 && Math.abs(go) > 0.05) {
      pressed = Math.abs(go)
      stop = BRAKE_BACK * pressed
      go = 0
    } else if (Math.abs(go) < 0.1) stop = pace < 0.3 ? BRAKE_HOLD : BRAKE_IDLE
    if (!free) stop = BRAKE_IDLE
    const boost = free && input.boost && go !== 0
    const knee = (boost ? BOOST_KNEE : KNEE) * firm
    const over = Math.max(0, pace - knee) / SOFTEN
    pedals.pull = (go * (boost ? BOOST_PULL : PULL)) / (1 + over)
    pedals.brake = stop
    pedals.hard = held || (hand > 0.5 && throttle < 0.1)
    pedals.slide = this.#slide * SLIDE * mix(mix(TAIL_SLOW, TAIL_FAST, unit((this.#charge - 8) / 9)), 1, throttle)
    pedals.free = this.#slide * (0.1 + 0.9 * throttle)
    const lie = this.#ground.y
    pedals.grip = 1 + GRAB * this.#slide * (1 - throttle)
    if (grounded && lie < SLIPPERY) pedals.grip *= mix(1, mix(0.1, 1, unit((lie - SHEER) / (SLIPPERY - SHEER))), 1 - unit((pace - 2) / 3))
    this.#reverse = go < 0 || (along < -0.3 && go <= 0)
    this.#drive = approach(this.#drive, Math.abs(go), real * (Math.abs(go) > this.#drive ? 12 : 14))
    this.#brake = approach(this.#brake, pressed, real * (pressed > this.#brake ? 12 : 14))
    const { drivetrain } = this
    drivetrain.choose(real, Math.abs(along) * PACE, this.#drive, this.#reverse, grounded > 1)
    const wheel = grounded ? (Math.abs(along) * PACE) / RADIUS : (Math.max(Math.abs(along), this.#drive * knee) * PACE) / RADIUS
    drivetrain.sound(real, wheel, this.#drive, boost ? 1.75 : 1)
  }

  #level(dt: number) {
    const n = this.#ground
    let x = 0
    let y = 0
    let z = 0
    for (const { contact, normal } of this.wheels) {
      if (!contact) continue
      x += normal.x
      y += normal.y
      z += normal.z
    }
    const size = Math.sqrt(x * x + y * y + z * z)
    if (size < 0.1) return
    const k = this.#air > 0.05 ? 1 : ease(9, dt)
    n.x += (x / size - n.x) * k
    n.y += (y / size - n.y) * k
    n.z += (z / size - n.z) * k
    const length = Math.sqrt(n.x * n.x + n.y * n.y + n.z * n.z) || 1
    n.x /= length
    n.y /= length
    n.z /= length
  }

  #steady(own: BodyState, pace: number, grounded: number, dt: number) {
    if (this.#sailing || this.#loose > 0) return
    const { spin, right, back, up, velocity: v } = own
    const n = this.#ground
    const dive = back.x * n.x + back.y * n.y + back.z * n.z
    const deep = mix(DIVE, PLUNGE, unit((this.#charge - 8) / 5))
    if (this.#held && pace > 3 && dive < Math.sin(deep)) {
      const nod = NOD * unit((pace - 2.4) / 8) * dt
      spin.x -= right.x * nod
      spin.y -= right.y * nod
      spin.z -= right.z * nod
    }
    const facing = up.x * n.x + up.y * n.y + up.z * n.z
    let ax = up.y * n.z - up.z * n.y
    let ay = up.z * n.x - up.x * n.z
    let az = up.x * n.y - up.y * n.x
    const size = Math.sqrt(ax * ax + ay * ay + az * az)
    if (size < 0.08 || facing < 0.05) return
    ax /= size
    ay /= size
    az /= size
    const angle = Math.atan2(size, facing)
    const rate = spin.x * ax + spin.y * ay + spin.z * az
    if (this.#held && pace > SOMERSAULT && dive > 0.16 && grounded < 4 && rate < 0) {
      const wanted = ((Math.PI * 2 - angle) * GRAVITY) / (2 * SAIL)
      v.x *= 0.82
      v.z *= 0.82
      v.y = Math.max(v.y, SAIL)
      spin.x = -right.x * wanted
      spin.y = -right.y * wanted
      spin.z = -right.z * wanted
      this.#sailing = true
      return
    }
    const limit = this.#held ? deep : this.#lifted ? 0.75 : LEAN
    const allowed = Math.sqrt(2 * TIP * Math.max(0, limit - angle))
    let change = rate < -allowed ? -allowed - rate : 0
    if (angle > limit && rate < 2.2) change += 18 * dt
    spin.x += ax * change
    spin.y += ay * change
    spin.z += az * change
    this.#nosing = this.#held && dive > 0.16
    if (!this.#nosing || !change) return
    let x = 0
    let z = 0
    for (const { contact, point } of this.wheels) {
      if (!contact) continue
      x += own.centre.x - point.x
      z += own.centre.z - point.z
    }
    v.y += ((az * x - ax * z) / grounded) * change
  }

  #carve(own: BodyState, x: number, z: number, dt: number) {
    const push = this.#slide * this.input.throttle
    if (push < 0.05 && this.#slide > 0.05) {
      const { spin, up } = own
      const turning = spin.x * up.x + spin.y * up.y + spin.z * up.z
      const over = (Math.sign(turning) * Math.max(0, Math.abs(turning) - SWIVEL)) * ease(14, dt)
      spin.x -= up.x * over
      spin.y -= up.y * over
      spin.z -= up.z * over
    }
    const before = Math.sqrt(x * x + z * z)
    if (push < 0.05 || before < LOOSE_FROM || own.up.y < 0.5) return
    const { spin, up, velocity: v } = own
    const after = Math.sqrt(v.x * v.x + v.z * v.z)
    if (after < before && after > 0.1) {
      const back = 1 + ((before - after) * CARRY * push) / after
      v.x *= back
      v.z *= back
    }
    const { steer } = this.input
    const bend = (-steer * BEND * push * dt) / before
    const vx = v.x + v.z * bend
    v.z -= v.x * bend
    v.x = vx
    const turning = spin.x * up.x + spin.y * up.y + spin.z * up.z
    const heading = (z * v.x - x * v.z) / (before * before * dt)
    const wanted = clamp(heading, -4, 4) + 4 * (-steer * DRIFT - this.drift)
    const change = (wanted - turning) * ease(11 * push, dt)
    spin.x += up.x * change
    spin.y += up.y * change
    spin.z += up.z * change
  }

  #catch(own: BodyState, dt: number) {
    const { spin, up } = own
    if (up.y < 0.3) return
    const turning = spin.x * up.x + spin.y * up.y + spin.z * up.z
    const x = spin.x - up.x * turning
    const y = spin.y - up.y * turning
    const z = spin.z - up.z * turning
    const rate = Math.sqrt(x * x + y * y + z * z)
    if (rate < 1.8) return
    const cut = 1 - Math.max(1.8, rate * Math.exp(-9 * dt)) / rate
    spin.x -= x * cut
    spin.y -= y * cut
    spin.z -= z * cut
  }

  #follow(wheel: Wheel, own: BodyState, dt: number) {
    const pedals = this.#pedals
    if (wheel.contact) {
      this.#tyres.settle(own, wheel)
      const locked = pedals.brake > BRAKE_BACK && (!wheel.seat.front || pedals.free < 0.4)
      const rolling = wheel.running / RADIUS
      const spare = this.boosting && Math.abs(pedals.pull) > 6 ? 1.5 : 1
      const wanted = locked ? 0 : rolling * spare
      wheel.whirl += (wanted - wheel.whirl) * ease(locked || spare > 1 ? 14 : 60, dt)
      const skid = Math.abs(wheel.sliding) + (locked ? Math.abs(wheel.running) : 0) + (spare - 1) * 3.4
      wheel.slip = unit((skid * PACE - 1.2) / 7)
      if (wheel.dynamic >= 0) this.#react(wheel, dt)
    } else {
      wheel.hang(dt)
      wheel.slip = 0
      const wanted = pedals.pull ? (Math.sign(pedals.pull) * BOOST_KNEE * 0.8) / RADIUS : 0
      wheel.whirl += (wanted - wheel.whirl) * ease(pedals.pull ? 5 : 0.7, dt)
    }
    wheel.angle += wheel.whirl * dt
  }

  #react(wheel: Wheel, dt: number) {
    const { normal, ahead, side, point, load, forward, sideways } = wheel
    const jolt = this.#jolt
    const push = load * dt
    jolt.x = -(normal.x * push + ahead.x * forward + side.x * sideways)
    jolt.y = -(normal.y * push + ahead.y * forward + side.y * sideways)
    jolt.z = -(normal.z * push + ahead.z * forward + side.z * sideways)
    this.physics.dynamics.bodies[wheel.dynamic].applyImpulseAtPoint(jolt, point, true)
  }

  #landing(own: BodyState) {
    const fall = -this.#fall * PACE
    if (fall < 3.5 || this.#air < 0.07) return
    const { x, y, z } = own.position
    let under = this.wheels[0]
    for (const wheel of this.wheels) if (wheel.contact) under = wheel
    this.physics.impacts.strike(SURFACES[under.surface].impact, unit((fall - 3) / 24), x, y, z)
    this.#squash.press(Math.min(4.6, fall * 0.21))
  }

  #fly(own: BodyState, dt: number) {
    if (this.#wreck > 0) return
    const { input } = this
    const { spin, up, right, back } = own
    const reach = unit((this.#air - 0.05) / 0.14)
    if (reach <= 0) return
    const left = this.#falling(own)
    if (this.#nosing && !input.handbrake) this.#nosing = false
    const over = input.brake - (this.#nosing ? 0 : Number(input.handbrake))
    const roll = Number(input.hop) > 0.5 ? input.steer : 0
    const trick = !this.#sailing && left > 0.3 && this.#air > 0.1 && (Math.abs(over) > 0.4 || Math.abs(roll) > 0.4)
    if (trick) {
      const axis = Math.abs(over) > 0.4 ? right : back
      const aim = (axis === right ? over : -roll) * TUMBLE
      const rate = spin.x * axis.x + spin.y * axis.y + spin.z * axis.z
      const change = clamp(aim - rate, -34 * dt, 34 * dt)
      spin.x += axis.x * change
      spin.y += axis.y * change
      spin.z += axis.z * change
      return
    }
    if (!roll) {
      const yaw = -input.steer * 2.2 * reach * dt
      spin.x += up.x * yaw
      spin.y += up.y * yaw
      spin.z += up.z * yaw
    }
    this.#aim(own, left, GUIDE * reach * dt)
  }

  #falling(own: BodyState) {
    const { centre, velocity: v } = own
    const hit = this.physics.cast(centre, DOWN, FALL, 'solid', this.#body.handle)
    const floor = this.#floor
    floor.x = floor.z = 0
    floor.y = 1
    if (hit) {
      floor.x = hit.normal.x * 0.8
      floor.z = hit.normal.z * 0.8
      floor.y = Math.sqrt(Math.max(0.3, 1 - floor.x * floor.x - floor.z * floor.z))
    }
    let height = Math.max(0, (hit ? hit.distance : FALL) - 0.8)
    const wet = centre.y - 0.4 - this.physics.water.still(centre.x, centre.z)
    if (wet < height) {
      height = Math.max(0, wet)
      floor.x = floor.z = 0
      floor.y = 1
    }
    return (v.y + Math.sqrt(v.y * v.y + 2 * GRAVITY * height)) / GRAVITY
  }

  #aim(own: BodyState, left: number, most: number) {
    const { spin, up } = own
    const n = this.#floor
    const time = Math.max(0.14, left * 0.8)
    const yaw = spin.x * n.x + spin.y * n.y + spin.z * n.z
    const x = spin.x - n.x * yaw
    const y = spin.y - n.y * yaw
    const z = spin.z - n.z * yaw
    const rate = Math.sqrt(x * x + y * y + z * z)
    let ax = up.y * n.z - up.z * n.y
    let ay = up.z * n.x - up.x * n.z
    let az = up.x * n.y - up.y * n.x
    const size = Math.sqrt(ax * ax + ay * ay + az * az)
    const facing = up.x * n.x + up.y * n.y + up.z * n.z
    let angle = Math.atan2(size, facing)
    if (size < 0.16 && rate > 0.6) {
      ax = x / rate
      ay = y / rate
      az = z / rate
      angle = facing > 0 ? 0 : Math.PI
    } else if (size > 1e-4) {
      ax /= size
      ay /= size
      az /= size
    } else return
    const natural = (x * ax + y * ay + z * az) * left
    const goal = angle + Math.round((natural - angle) / TAU) * TAU
    const wanted = clamp(goal / time, -9, 9)
    const dx = ax * wanted - x
    const dy = ay * wanted - y
    const dz = az * wanted - z
    const change = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (change < 1e-6) return
    const share = Math.min(1, most / change)
    spin.x += dx * share
    spin.y += dy * share
    spin.z += dz * share
  }

  #right(own: BodyState, real: number) {
    const { up, spin, velocity: v, back } = own
    if (up.y > OVER || this.#wreck > 0) {
      if (up.y > 0.8 && this.#air === 0) this.#turns = 0
      this.#over = this.#lying = 0
      return
    }
    const wait = this.#turns || this.#escape.leaps ? RETRY : TURTLE
    const held = Number(this.input.handbrake) > 0.5
    this.#lying += real
    this.#over += this.#drive > 0.5 ? real * 1.4 : real
    if (held) return
    if (up.y > -0.45 && this.#over < wait && this.#over > 0.12) this.#tip(own, real)
    if (this.#over < wait) return
    const { position: p } = own
    const mark = this.#mark
    this.#turtle.seconds = this.#lying
    this.#news.turtle = this.#turns === 0 && this.#lying > 1
    this.#over = this.#lying = 0
    const wedged = this.#turns > 0 && Math.hypot(p.x - mark.x, p.y - mark.y, p.z - mark.z) < WEDGED
    this.#turns++
    if (wedged || !this.#escape.leap(p, this.#wild(p) ? 1 : 2)) {
      this.#news.lost = true
      return
    }
    mark.x = p.x
    mark.y = p.y
    mark.z = p.z
    this.#launch(own, LEAP, v.x * 0.4, v.z * 0.4)
  }

  #fetch() {
    const adrift = this.#abroad || (!this.#home && this.#escape.adrift(this.physics, this.safe))
    const spot = adrift ? this.#escape.mooring(this.physics, this.#frame.position, this.#body.handle) : null
    this.respawn(spot ? { ...spot, afloat: true } : this.safe)
    this.#news.back = true
  }

  #sunk(own: BodyState) {
    const { centre, position: p, velocity: v } = own
    const { ground } = this.physics
    const gap = centre.y - ground.height(centre.x, centre.z)
    if (gap > -SUNK) return false
    const normal = slopeUnder(this.physics, centre.x, centre.z)
    const depth = -gap * normal.y
    if (depth < SUNK) return false
    if (depth > DEEP || this.#sinks++ > 2) {
      this.#fetch()
      return true
    }
    const body = this.#body
    const lift = depth + 1
    p.x += normal.x * lift
    p.y += normal.y * lift
    p.z += normal.z * lift
    const into = Math.min(0, v.x * normal.x + v.y * normal.y + v.z * normal.z)
    v.x -= normal.x * into
    v.y -= normal.y * into
    v.z -= normal.z * into
    body.setTranslation(p, true)
    body.setLinvel(v, true)
    this.#mercy = MERCY
    own.read(body)
    return false
  }

  #launch(own: BodyState, lift: number, x: number, z: number) {
    const { up, spin, velocity: v, back } = own
    const angle = Math.acos(clamp(up.y, -1, 1))
    let ax = -up.z
    let az = up.x
    const size = Math.sqrt(ax * ax + az * az)
    if (size > (up.y > 0 ? 1e-4 : 0.35)) {
      ax /= size
      az /= size
    } else {
      const flat = Math.sqrt(back.x * back.x + back.z * back.z) || 1
      ax = back.x / flat
      az = back.z / flat
    }
    const rate = angle / (((2 * lift) / GRAVITY) * 0.72)
    v.x = x
    v.y = lift
    v.z = z
    spin.x = ax * rate
    spin.y = 0
    spin.z = az * rate
    this.#over = 0
    this.#mercy = MERCY
    this.#squash.press(-2)
  }

  #free(own: BodyState, real: number, grounded: number, pace: number, swimming: boolean) {
    const { input, physics } = this
    const { position: p, back, up } = own
    const boat = this.#boat
    const sea = boat.ring > 0.5
    if (this.#wreck > 0 || up.y < 0 || (this.#wet > 0.3 && !sea)) return
    const go = input.throttle - input.brake
    const held = !sea || this.#touching > 0 || (swimming && (up.y < ASLANT || pace < HALTED))
    const way = held && Math.abs(go) > 0.5 && Number(input.handbrake) < 0.5 && !this.#polite ? Math.sign(go) : 0
    const answer = this.#escape.step(p, way, sea ? (boat.steady ? 4 : 0) : grounded, this.#touching > 0, up.y, pace, real, sea)
    if (answer === 'none') return
    if (answer === 'return' || (!sea && this.#escape.leaps > 1 && this.#wild(p))) {
      this.#news.lost = true
      return
    }
    const from = this.#point
    const ray = this.#ray
    const strong = this.#escape.gentle ? 0.7 : this.#escape.leaps > 1 ? 1.35 : 1
    const reach = REACH * strong
    let best = -Infinity
    let bx = 0
    let bz = 0
    let inside = 0
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4
      const x = Math.cos(angle)
      const z = Math.sin(angle)
      from.x = p.x
      from.y = p.y + 1.5
      from.z = p.z
      ray.x = x
      ray.y = 0
      ray.z = z
      const wall = physics.cast(from, ray, LOOK, 'solid', this.#body.handle)?.distance ?? LOOK
      if (wall < 0.01) inside++
      let score = (wall / LOOK) * 1.4 - (back.x * x + back.z * z) * way * 0.2
      ray.x = ray.z = 0
      ray.y = -1
      for (let side = -1; side < 2; side++) {
        from.x = p.x + x * reach - z * side * 1.3
        from.z = p.z + z * reach + x * side * 1.3
        const floor = physics.ground.height(from.x, from.z)
        from.y = Math.max(floor, p.y) + 3
        if (physics.cast(from, ray, from.y - floor - 0.4, 'solid', this.#body.handle)) score -= 0.35
        score += clamp((p.y - floor) / 3, -1, 0.6) * 0.15
      }
      if (score <= best) continue
      best = score
      bx = x
      bz = z
    }
    if (inside === 8 || best < NARROW) {
      this.#news.lost = true
      return
    }
    const lift = 5.2 * strong
    const push = (reach * GRAVITY) / (2 * lift)
    this.#launch(own, lift, bx * push, bz * push)
    this.#news.hop = true
  }

  #wild(at: Vec) {
    const { physics } = this
    return Math.min(slopeUnder(physics, at.x + 3, at.z).y, slopeUnder(physics, at.x - 3, at.z).y, slopeUnder(physics, at.x, at.z + 3).y, slopeUnder(physics, at.x, at.z - 3).y) < WILD
  }

  #tip(own: BodyState, real: number) {
    const { up, spin } = own
    this.#settling = 0.3
    const size = Math.sqrt(up.x * up.x + up.z * up.z) || 1
    const ax = -up.z / size
    const az = up.x / size
    const rate = spin.x * ax + spin.z * az
    const change = Math.min(26 * PACE * real, Math.max(0, 2.4 - rate))
    spin.x += ax * change
    spin.z += az * change
  }

  #helm() {
    const { input } = this
    const helm = this.#hands
    const free = this.#wreck <= 0 ? 1 : 0
    helm.throttle = input.throttle * free
    helm.brake = input.brake * free
    helm.steer = input.steer * free
    helm.handbrake = Number(input.handbrake) * free
    helm.boost = input.boost
    return helm
  }

  #swim(own: BodyState, dt: number, grounded: number, along: number) {
    const { water } = this.physics
    const level = water.height(own.position.x, own.position.z)
    const depth = level - own.position.y
    if (depth < 0.03 || depth > 60) {
      this.#wet = approach(this.#wet, 0, (dt / PACE) * 3)
      return
    }
    const { velocity: v, back, up } = own
    const boat = this.#boat
    const wheels = 1 - boat.ring
    const wade = unit(depth / 0.5) * unit(depth / 0.2) * wheels
    const pace = Math.sqrt(v.x * v.x + v.z * v.z)
    const drag = SCRUB * wade * (4 + pace * 5)
    own.push(-v.x * drag, 0, -v.z * drag)
    const share = boat.ring < 0.5 ? water.float(own, HULL) : 0
    if (share > 0.2 && grounded < 3) {
      const way = Math.sign(this.#pedals.pull)
      const boost = this.boosting ? 2.1 : 1
      const reach = (1 - unit((along * way) / (PADDLE_PACE * boost))) * unit((share - 0.2) * 4)
      const push = PADDLE * boost * this.#drive * way * reach
      own.push(-back.x * push, 0, -back.z * push)
      if (this.#leaping) {
        v.y = Math.max(v.y, 0) + LEAP_WET
        this.#news.hop = true
      }
      own.twist(0, -this.input.steer * 2600 * (way || 1) * unit(0.25 + this.#drive), 0)
      own.twist(-own.spin.x * 1400, -own.spin.y * 1900, -own.spin.z * 1400)
    }
    this.#leaping = false
    const now = unit(depth / 1.15)
    const hit = (Math.abs(v.y) * 0.8 + pace * 0.5) * PACE
    if (this.#wet < 0.05 && now >= 0.05 && hit > 1.6 && this.physics.time - this.#splashed > 0.6) {
      this.#splashed = this.physics.time
      this.#point.x = own.position.x - back.x * 1.4
      this.#point.y = level
      this.#point.z = own.position.z - back.z * 1.4
      this.physics.splash(hit / 20, this.#point)
    }
    this.#wet = approach(this.#wet, up.y > 0 ? now : 1, (dt / PACE) * 5)
  }

  #feel(body: RigidBody, real: number) {
    const now = body.linvel(this.#found)
    const expected = this.#expected
    const x = now.x - expected.x
    const y = now.y - expected.y
    const z = now.z - expected.z
    const size = Math.sqrt(x * x + y * y + z * z) * PACE
    if (size > 0.2) this.#touching = TOUCH
    if (size > SHOVE) this.#restrain(body, now)
    const blow = this.#blow
    if (size > HIT_FROM) {
      if (this.#flat && this.#braced <= 0 && x * x + z * z > y * y) this.#brace(body)
      if (this.#blowing <= 0) {
        this.#blowing = HIT_WINDOW
        this.#blown = Math.sqrt(expected.x * expected.x + expected.y * expected.y + expected.z * expected.z) * PACE
        blow.x = blow.y = blow.z = 0
        this.#came.x = expected.x
        this.#came.y = expected.y
        this.#came.z = expected.z
      }
      blow.x += x
      blow.y += y
      blow.z += z
    }
    if (this.#blowing <= 0) return
    this.#blowing -= real
    if (this.#blowing <= 0) this.#hit(body)
  }

  #brace(body: RigidBody) {
    const { x, y, z } = body.translation(this.#point)
    const { up } = this.#frame
    const at = this.#point
    at.x = x + up.x * HOLLOW_AT
    at.y = y + up.y * HOLLOW_AT
    at.z = z + up.z * HOLLOW_AT
    if (!this.physics.occupied(at, body.rotation(this.#turned), HOLLOW)) this.#braced = BRACED
  }

  #restrain(body: RigidBody, now: Vec) {
    const expected = this.#expected
    const turning = this.#turning
    const had = Math.sqrt(expected.x * expected.x + expected.y * expected.y + expected.z * expected.z)
    const has = Math.sqrt(now.x * now.x + now.y * now.y + now.z * now.z)
    const most = had * 1.1 + SHOVE / PACE
    if (has > most) {
      const share = most / has
      now.x *= share
      now.y *= share
      now.z *= share
      body.setLinvel(now, true)
    }
    body.angvel(turning)
    const whirl = Math.sqrt(turning.x * turning.x + turning.y * turning.y + turning.z * turning.z)
    if (whirl <= WHIRL) return
    turning.x *= WHIRL / whirl
    turning.y *= WHIRL / whirl
    turning.z *= WHIRL / whirl
    body.setAngvel(turning, true)
  }

  #rebound(body: RigidBody, blow: Vec, v: Vec) {
    const flat = Math.sqrt(blow.x * blow.x + blow.z * blow.z)
    if (flat < 2 || flat < Math.abs(blow.y)) return
    const x = blow.x / flat
    const z = blow.z / flat
    const into = -(this.#came.x * x + this.#came.z * z)
    const out = v.x * x + v.z * z
    const missing = SPRINGY * into - out
    if (into < 2 || out < -0.2 * into || missing <= 0) return
    v.x += x * missing
    v.z += z * missing
    blow.x += x * missing
    blow.z += z * missing
    body.setLinvel(v, true)
  }

  #hit(body: RigidBody) {
    const blow = this.#blow
    const own = this.#frame
    own.read(body)
    const { right, back, up, spin, velocity: v, position } = own
    this.#rebound(body, blow, v)
    const flat = Math.sqrt(blow.x * blow.x + blow.z * blow.z)
    const size = Math.sqrt(flat * flat + blow.y * blow.y)
    const hard = Math.min(size * PACE, this.#blown * 2.4 + CRASH_FROM * 0.9)
    if (hard < CRASH_FROM) return
    const x = -(blow.x * right.x + blow.y * right.y + blow.z * right.z) / size
    const y = -(blow.x * up.x + blow.y * up.y + blow.z * up.z) / size
    const z = -(blow.x * back.x + blow.y * back.y + blow.z * back.z) / size
    const reach = Math.min(HALF.x / Math.max(1e-3, Math.abs(x)), HALF.y / Math.max(1e-3, Math.abs(y)), HALF.z / Math.max(1e-3, Math.abs(z)))
    const force = Math.min(6, hard * 0.2)
    this.#squash.press(Math.abs(y) * force * 0.8, Math.abs(z) * force, Math.abs(x) * force)
    if (this.#hushed <= 0 && this.#wreck <= 0) {
      this.#hushed = 0.28
      this.#crash.force = unit((hard - 4) / 34)
      this.#crash.speed = this.#blown
      own.toWorld(x * reach, MIDDLE + y * reach, z * reach, this.#crash.position as Vec)
      this.#news.crash = true
      if (flat * PACE > 9) {
        const pop = Math.min(2.5, flat * 0.13)
        const nose = clamp(z * flat * 0.13, -1.7, 1.7)
        v.y = Math.max(v.y, 0) + pop
        spin.x += right.x * nose
        spin.y += right.y * nose + x * z * flat * 0.1
        spin.z += right.z * nose
        body.setLinvel(v, true)
        body.setAngvel(spin, true)
      }
    }
    if (this.#wreck <= 0 && this.#mercy <= 0 && position.y > ABYSS) this.#hurt(() => this.#damage.crash(hard * mix(1, CUSHION, this.#boat.ring)))
  }

  #haunt(ghost: boolean) {
    this.#ghost = ghost
    this.#dress()
  }

  #dress() {
    const { colliders } = this.physics.world
    this.#colliders.forEach((handle, i) => {
      const shell = this.#shells[i]
      if (shell === GROUPS.belly) return
      const meets = (this.#ghost ? FIXED : ALL) & (this.#flat && this.#low.includes(i) ? ALL ^ FIXED : ALL)
      colliders.get(handle)?.setCollisionGroups(((shell & ~ALL) | (shell & meets)) >>> 0)
    })
  }

  #hurt(harm: () => void) {
    harm()
    if (this.#damage.value < 1) return
    const own = this.#frame
    own.read(this.#body)
    const { velocity: v, spin, position } = own
    this.#wreck = WRECKED
    this.#loose = 0.4
    this.#immune = 0.35
    this.#wreckage.position.set(position.x, position.y + MIDDLE, position.z)
    this.#news.wreck = true
    this.#dice = (this.#dice * 16807) % 2147483647
    const way = (this.#dice % 628) / 100
    const slow = Math.min(0.45, WRECK_DRIFT / Math.max(1e-3, Math.sqrt(v.x * v.x + v.z * v.z)))
    v.x *= slow
    v.z *= slow
    v.y = Math.max(v.y, 0) * 0.4 + 9.4
    spin.x = Math.cos(way) * 4.2
    spin.y = 1.4 * (this.#dice % 2 ? 1 : -1)
    spin.z = Math.sin(way) * 4.2
    this.#body.setLinvel(v, true)
    this.#body.setAngvel(spin, true)
    this.#haunt(true)
    if (!this.calm) tempo.slow(0.25, 0.9, 0.08, 0.5)
  }

  #settle(real: number, asked: boolean, grounded: number, pace: number) {
    const { spin, up, back, position } = this.#frame
    let calm = !asked && grounded === 4 && this.#wet === 0 && this.#wreck <= 0 && pace < 0.02 && Math.abs(spin.x) + Math.abs(spin.y) + Math.abs(spin.z) < 0.02
    for (const wheel of this.wheels) if (wheel.dynamic >= 0) calm = false
    this.#quiet = calm ? this.#quiet + real : 0
    if (this.#quiet > 0.6) {
      this.#resting = true
      this.#body.sleep()
      this.physics.walkers.relax()
    }
    const moored = this.#boat.steady && this.#touching === 0
    const firm = grounded === 4 && this.#wet < 0.05
    this.#safeFor = (firm || moored) && up.y > 0.85 && this.#wreck <= 0 ? this.#safeFor + real : 0
    if (this.#safeFor > 0.7) {
      const { x, y, z } = position
      const yaw = Math.atan2(back.x, back.z)
      this.#safeFor = 0
      this.#abroad = !firm
      if (firm) Object.assign(this.safe, { x, y, z, yaw })
      if (moored || pace * PACE > DRIVEN) this.#escape.keep(x, y, z, yaw, moored)
    }
    const { focus } = this.physics
    focus.x = position.x
    focus.y = position.y
    focus.z = position.z
  }

  #sway(dt: number) {
    const { input } = this
    const grounded = this.#air === 0 && this.#wreck <= 0
    const pace = unit(Math.abs(this.speed) / 22)
    const roll = grounded ? input.steer * pace * (this.#boat.afloat ? -0.09 : 0.115) : 0
    const pitch = grounded ? (this.boosting ? 0.06 : this.#drive * 0.03) * (this.#reverse ? -1 : 1) * unit(1.6 - pace) - this.#brake * 0.05 * unit(pace * 4) : 0
    this.#roll += (roll - this.#roll) * ease(9, dt)
    this.#pitch += (pitch - this.#pitch) * ease(8, dt)
    const lean = this.#lean
    const r = this.#roll / 2
    const p = this.#pitch / 2
    lean.x = Math.sin(p) * Math.cos(r)
    lean.y = -Math.sin(p) * Math.sin(r)
    lean.z = Math.cos(p) * Math.sin(r)
    lean.w = Math.cos(p) * Math.cos(r)
  }

  #stranded(dt: number) {
    const pushing = this.#drive > 0.5 && this.#wreck <= 0
    if (!pushing || this.state.speed > 1.1) this.stuck = 0
    else this.stuck += dt
  }

  #tell(dt: number) {
    const { events } = this.physics
    const news = this.#news
    if (news.hop) events.emit('hop')
    if (news.lift) events.emit('lowrider', { up: news.lift > 0 })
    if (news.turtle) events.emit('turtle', this.#turtle)
    if (news.crash) events.emit('crash', this.#crash)
    if (this.#stunts.landed) events.emit('flip', this.#stunts.landed)
    this.#stunts.landed = null
    if (news.lost) this.#fetch()
    if (news.back) events.emit('respawn')
    news.back = false
    const broke = news.wreck
    news.hop = news.turtle = news.crash = news.wreck = false
    news.lift = 0
    if (broke) events.emit('wreck', this.#wreckage)
    else if (this.#wreck > 0) {
      this.#wreck -= dt
      if (this.#wreck <= 0) {
        this.#wreck = 0.01
        this.respawn(this.safe)
        events.emit('respawn')
      }
    }
    if (!news.fixed) return
    news.fixed = false
    events.emit('repaired')
  }

  #keep() {
    const b = this.#after
    const { position, rotation, velocity } = this.#frame
    this.#body.translation(position)
    this.#body.rotation(rotation)
    this.#body.linvel(velocity)
    b[0] = position.x
    b[1] = position.y
    b[2] = position.z
    b[3] = rotation.x
    b[4] = rotation.y
    b[5] = rotation.z
    b[6] = rotation.w
    const shown = this.#ride ? Math.min(PACE, WAFT / Math.max(0.01, Math.hypot(velocity.x, velocity.y, velocity.z))) : PACE
    b[7] = velocity.x * shown
    b[8] = velocity.y * shown
    b[9] = velocity.z * shown
    for (let i = 0; i < 4; i++) {
      const wheel = this.wheels[i]
      const s = POSE + i * 3
      b[s] = wheel.drop
      b[s + 1] = wheel.angle
      b[s + 2] = wheel.steer
    }
  }
}

const between = (a: Float64Array, b: Float64Array, i: number, t: number, sign = 1) => a[i] * sign + (b[i] - a[i] * sign) * t

const multiply = (a: { x: number; y: number; z: number; w: number }, b: { x: number; y: number; z: number; w: number }, out: { x: number; y: number; z: number; w: number }) => {
  const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y
  const y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x
  const z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w
  const w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z
  out.x = x
  out.y = y
  out.z = z
  out.w = w
}

const slopeUnder = (physics: Physics, x: number, z: number): Vec => {
  const { ground } = physics
  const r = 1.2
  const nx = (ground.height(x - r, z) - ground.height(x + r, z)) / (2 * r)
  const nz = (ground.height(x, z - r) - ground.height(x, z + r)) / (2 * r)
  const length = Math.sqrt(nx * nx + nz * nz + 1)
  return { x: nx / length, y: 1 / length, z: nz / length }
}
