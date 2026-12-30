import type { Collider, RigidBody } from '@dimforge/rapier3d-compat'
import type { BodyState } from './body.ts'
import { GRAVITY, MASS, SWING } from './car.ts'
import { GROUPS } from './groups.ts'
import { approach, mix, unit, vec, type Vec } from './math.ts'
import { PACE } from './pace.ts'
import type { Physics } from './world.ts'

export interface Helm {
  throttle: number
  brake: number
  steer: number
  handbrake: number
  boost: boolean
}

const LINE = 0.52
const LAYER = 0.55
const VOLUME = 3.3
const SPOTS = [[-0.92, -1.5], [0.92, -1.5], [-0.98, -0.5], [0.98, -0.5], [-0.98, 0.5], [0.98, 0.5], [-0.92, 1.5], [0.92, 1.5], [0, -1.8], [0, 1.8]]
const DENSE = 1000 * GRAVITY
const DAMP = 5200
const SLAM = 2.2
const SLAM_FROM = 2.4

const FLOATS = 0.95
const GROUNDS = 0.74
const LIP = 0.35
const LOOKS = [0, 1.5, 2.7]
const AHEAD = 0.22
const EYE = 0.9
const SIGHT = 3
const BANK = 0.85
const AGROUND = 0.3
const REST = 0.4
const DIP = 0.3
const SOON = 0.5
const HIGH = 2.6
const INFLATE = 3
const DEFLATE = 1.6

const PUSH = 4.6
const KNEE = 5.2
const BOOST_PUSH = 8
const BOOST_KNEE = 11
const BACK_PUSH = 2.4
const BACK_KNEE = 1.6
const BRAKE = 6
const DRAG = 0.12
const RUSH = 0.035
const KEEL = 1.5
const LOOSE = 0.32
const TURN = 0.74
const ANSWER = 3
const PRY = 12
const LEAN = 3700
const NOSE = 0.7
const PLANE = 2300
const CALM = 900
const RIGHT = 9000
const SLIP = 7
const LEAP = 4.6
const STEADY = 0.25
const PINNED = 0.55
const PATIENT = 0.3
const STAYS = 0.75
const SHEER = 1.05
const GLIDE = 5
const FEELER = 8
const FEELERS = [0.5, 0.95, 1.4]
const HULL = 0.7
const KNOCK = 2.2
const WALL = 0.82
const STEEP = 0.75
const BUFFER = 3.8
const BUMP = 0.55
const FADES = 14
const RISEN = 0.5
const LEVEL = 0.88
const HOP = 0.8
const JOLT = 0.35
const TUMBLE = 0.35
const SETTLE = 52
const STILL = 13
const GRAZE = 0.35
const CLIMB = 0.42

export class Boat {
  afloat = false
  ring = 0
  share = 0
  along = 0
  #physics: Physics
  #ignore: number
  #hoops: Collider[]
  #hooped = false
  #shoal = 0
  #dry = 0
  #since = 0
  #pinned = 0
  #turn = 0
  #from = vec()
  #feeler = vec()
  #down = vec(0, -1, 0)
  #point = vec()
  #velocity = vec()
  #stream = { x: 0, z: 0 }
  #bump = 0
  #last = vec()
  #blow = vec()

  constructor(physics: Physics, body: RigidBody) {
    this.#physics = physics
    this.#ignore = body.handle
    const { R, world } = physics
    const long = (x: number, z: number, half: number, across: boolean) => {
      const turn = across ? { x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 } : { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }
      return R.ColliderDesc.capsule(half, 0.3).setTranslation(x, LINE, z).setRotation(turn)
    }
    const hoops = [long(-1.3, 0, 1.35, false), long(1.3, 0, 1.35, false), long(0, -2.3, 0.4, true), long(0, 2.3, 0.4, true)]
    for (const x of [-0.98, 0.98]) for (const z of [-1.95, 1.95]) hoops.push(R.ColliderDesc.ball(0.32).setTranslation(x, LINE, z))
    this.#hoops = hoops.map((desc) =>
      world.createCollider(
        desc
          .setDensity(0)
          .setFriction(0.05)
          .setFrictionCombineRule(R.CoefficientCombineRule.Min)
          .setRestitution(0.5)
          .setRestitutionCombineRule(R.CoefficientCombineRule.Average)
          .setCollisionGroups(GROUPS.car)
          .setEnabled(false),
        body
      )
    )
    physics.claim(this.#hoops.map(({ handle }) => handle))
  }

  get colliders() {
    return this.#hoops.map(({ handle }) => handle)
  }

  get steady() {
    return this.afloat && this.share > STEADY
  }

  reset(afloat = false) {
    this.afloat = afloat
    this.ring = Number(afloat)
    this.share = this.along = this.#shoal = this.#dry = this.#since = this.#pinned = this.#turn = this.#bump = 0
    this.#hoop()
  }

  sense(own: BodyState, real: number, air: number, grounded: number) {
    const { water } = this.#physics
    const { position: p, velocity: v } = own
    const level = water.height(p.x, p.z)
    const over = p.y - level
    const was = this.afloat
    this.#since += real
    if (!(over < HIGH) || over < -40) this.afloat = false
    else {
      const depth = this.#depth(own, level)
      if (was) {
        this.#shoal = depth < GROUNDS && this.#bump === 0 ? this.#shoal + real : 0
        this.#dry = this.share < 0.05 && air === 0 && this.#bump === 0 ? this.#dry + real : 0
        this.afloat = !(this.#shoal > 0.05 || this.#dry > AGROUND)
      } else if (depth > FLOATS) {
        const falling = air > 0.12 && v.y < 0 && over < -v.y * PACE * SOON
        this.afloat = falling || (this.#since > REST && over < -DIP && grounded < 3)
      }
    }
    if (was !== this.afloat) this.#since = this.#shoal = this.#dry = 0
    this.ring = approach(this.ring, this.afloat ? 1 : 0, real * (this.afloat ? INFLATE : DEFLATE))
    this.#hoop()
    return this.afloat
  }

  step(own: BodyState, helm: Helm, dt: number, leaping: boolean, touching: boolean) {
    const real = dt / PACE
    this.#bump = Math.max(0, this.#bump - real)
    this.#feel(own, touching, real)
    if (touching && this.afloat && this.ring > 0.9) this.#knock(own, helm)
    if (this.#bump > 0) this.#settle(own)
    this.#sail(own, helm, dt, leaping, touching)
    this.#last.x = own.velocity.x
    this.#last.y = own.velocity.y
    this.#last.z = own.velocity.z
  }

  #feel({ velocity: v }: BodyState, touching: boolean, real: number) {
    const blow = this.#blow
    const last = this.#last
    const keep = touching ? Math.exp(-real * FADES) : 0
    const fresh = touching ? 1 : 0
    blow.x = blow.x * keep + (v.x - last.x) * fresh
    blow.y = blow.y * keep + (v.y - last.y) * fresh
    blow.z = blow.z * keep + (v.z - last.z) * fresh
  }

  #knock(own: BodyState, helm: Helm) {
    const { spin, up, back, position: p } = own
    const last = this.#last
    const { x, y, z } = this.#blow
    const go = Math.sign(helm.throttle - helm.brake) || 1
    const long = Math.sqrt(back.x * back.x + back.z * back.z) || 1
    const fx = (-back.x / long) * go
    const fz = (-back.z / long) * go
    const flat = Math.sqrt(x * x + z * z)
    const hard = flat > KNOCK && flat > STEEP * Math.abs(y)
    if (!hard && (this.#bump > 0 || -back.y * go < CLIMB)) return
    const way = this.#feeler
    const from = this.#from
    way.x = hard ? -x / flat : fx
    way.y = 0
    way.z = hard ? -z / flat : fz
    from.x = p.x
    from.y = p.y + HULL
    from.z = p.z
    const wall = this.#physics.cast(from, way, BUFFER, 'solid', this.#ignore)
    if (!wall || wall.normal.y > WALL || !this.#still(wall.collider)) return
    this.#bump = BUMP
    this.#blow.x = this.#blow.y = this.#blow.z = 0
    const turning = spin.x * up.x + spin.y * up.y + spin.z * up.z
    spin.x = up.x * turning + (spin.x - up.x * turning) * TUMBLE
    spin.y = up.y * turning + (spin.y - up.y * turning) * TUMBLE
    spin.z = up.z * turning + (spin.z - up.z * turning) * TUMBLE
    const along = last.x * way.x + last.z * way.z
    const aside = (last.x - way.x * along) * fz - (last.z - way.z * along) * fx
    this.#pinned = Math.min(STAYS, (Math.asin(unit(fx * way.x + fz * way.z)) + 0.2) / (SHEER * PACE))
    this.#turn = Math.abs(aside) > GRAZE * Math.max(1, Math.abs(along)) ? Math.sign(aside) : this.#freer(p, fx, fz)
  }

  #still(collider: number) {
    return this.#physics.world.getCollider(collider)?.parent()?.isFixed() !== false
  }

  #settle(own: BodyState) {
    const { velocity: v, spin, up } = own
    const last = this.#last
    if (v.y - last.y > JOLT) v.y = Math.max(last.y, Math.min(v.y, HOP))
    const turning = spin.x * up.x + spin.y * up.y + spin.z * up.z
    const calm = STILL * SWING
    const firm = SETTLE * SWING
    own.twist(-up.z * firm - (spin.x - up.x * turning) * calm, -(spin.y - up.y * turning) * calm, up.x * firm - (spin.z - up.z * turning) * calm)
  }

  #sail(own: BodyState, helm: Helm, dt: number, leaping: boolean, touching: boolean) {
    const { water } = this.#physics
    const { velocity: v, back, up, right, spin } = own
    const point = this.#point
    const speed = this.#velocity
    const lift = (DENSE * VOLUME * this.ring) / SPOTS.length
    const damp = (DAMP * this.ring) / SPOTS.length
    let wet = 0
    for (const [x, z] of SPOTS) {
      own.toWorld(x, LINE, z, point)
      const deep = (water.height(point.x, point.z) - point.y + LAYER) / (2 * LAYER)
      if (!(deep > 0)) continue
      const soaked = Math.min(1, deep)
      wet += soaked
      own.velocityAt(point, speed)
      const slam = speed.y < -SLAM_FROM ? Math.min(0.5 / dt, SLAM * (-speed.y - SLAM_FROM)) * (MASS / SPOTS.length) : 0
      own.pushAt(0, lift * (soaked + Math.min(2, Math.max(0, deep - 1))) - speed.y * (damp * Math.min(1, soaked * 2) + slam * soaked), 0, point)
    }
    this.share = wet / SPOTS.length
    if (up.y < 0.6 && (touching || this.share > 0.02)) this.#right(own)
    if (this.share < 0.02 && !touching) return
    const hold = unit(this.share * 2)
    if (touching && this.share < 0.45) {
      const slide = MASS * SLIP * this.ring * (1 - this.share)
      own.push(up.x * slide, 0, up.z * slide)
    }
    const stream = this.#stream
    stream.x = stream.z = 0
    water.flow?.(own.position.x, own.position.z, stream)
    const rx = v.x - stream.x / PACE
    const rz = v.z - stream.z / PACE
    const flat = Math.sqrt(back.x * back.x + back.z * back.z) || 1
    const fx = -back.x / flat
    const fz = -back.z / flat
    const along = (this.along = rx * fx + rz * fz)
    const aside = rz * fx - rx * fz
    const slide = helm.handbrake
    const go = helm.throttle - helm.brake
    const way = Math.sign(go)
    const boost = helm.boost && go !== 0
    const stopping = way * along < -0.4
    const knee = boost ? BOOST_KNEE : way < 0 ? BACK_KNEE : KNEE
    const power = stopping ? BRAKE : boost ? BOOST_PUSH : way < 0 ? BACK_PUSH : PUSH
    const thrust = (go * power) / (1 + Math.max(0, along * way - knee))
    const drag = along * (DRAG + RUSH * Math.abs(along)) * (1 + slide * 0.8)
    const keel = aside * mix(KEEL, LOOSE, slide)
    const climb = touching ? unit((up.y - RISEN) / (LEVEL - RISEN)) : 1
    const ahead = MASS * (thrust * unit((this.share - 0.1) * 2.4) * (1 - unit(this.#bump / BUMP)) * climb - drag * hold)
    const across = -MASS * hold * keel
    own.push(fx * ahead - fz * across, 0, fz * ahead + fx * across)

    const pace = Math.abs(along)
    const turning = spin.x * up.x + spin.y * up.y + spin.z * up.z
    const reach = 0.3 + 0.7 * unit(Math.max(pace / 2.4, Math.abs(go) * 0.6))
    const sheer = this.#sheer(own, helm, way * fx, way * fz, dt / PACE) * hold
    own.push(way * fz * sheer * MASS * GLIDE, 0, -way * fx * sheer * MASS * GLIDE)
    const wanted = sheer * SHEER - helm.steer * TURN * reach * (1 + slide * 0.5) * (along < -0.4 ? -1 : 1)
    const yaw = (wanted - turning) * SWING * (touching ? PRY : ANSWER * hold)
    const roll = -helm.steer * LEAN * unit(pace / 5) * hold
    const pitch = (MASS * thrust * NOSE + PLANE * unit(along / 6)) * hold
    own.twist(
      up.x * yaw + back.x * roll + right.x * pitch - spin.x * CALM * hold,
      up.y * yaw + back.y * roll + right.y * pitch - spin.y * CALM * 0.2 * hold,
      up.z * yaw + back.z * roll + right.z * pitch - spin.z * CALM * hold
    )
    if (leaping && this.share > 0.12) v.y = Math.max(v.y, 0) + LEAP
  }

  #sheer(own: BodyState, helm: Helm, x: number, z: number, real: number) {
    const { velocity: v } = own
    const idle = (!x && !z) || helm.handbrake > 0.5
    const pinned = !idle && v.x * v.x + v.z * v.z < PINNED * PINNED
    this.#pinned = idle ? 0 : approach(this.#pinned, pinned ? STAYS : 0, real)
    if (this.#pinned === 0) this.#turn = 0
    if (!this.#turn && this.#pinned > PATIENT) this.#turn = this.#freer(own.position, x, z)
    return Math.abs(helm.steer) > 0.3 && this.#turn ? -Math.sign(helm.steer) : this.#turn
  }

  #freer(at: Vec, x: number, z: number) {
    const { water } = this.#physics
    const from = this.#from
    const way = this.#feeler
    from.x = at.x
    from.y = Math.max(at.y, water.height(at.x, at.z)) + HULL
    from.z = at.z
    let left = 0
    for (const angle of FEELERS) {
      for (const side of [1, -1]) {
        const sin = Math.sin(angle) * side
        const cos = Math.cos(angle)
        way.x = x * cos + z * sin
        way.y = 0
        way.z = z * cos - x * sin
        left += side * (this.#physics.cast(from, way, FEELER, 'solid', this.#ignore)?.distance ?? FEELER)
      }
    }
    return left < 0 ? -1 : 1
  }

  #right(own: BodyState) {
    const { up, back } = own
    const size = Math.sqrt(up.x * up.x + up.z * up.z)
    const ax = size > 0.05 ? -up.z / size : back.x
    const az = size > 0.05 ? up.x / size : back.z
    const force = RIGHT * (1.4 - up.y) * this.ring
    own.twist(ax * force, 0, az * force)
  }

  #depth(own: BodyState, level: number) {
    const { position: p, back, velocity: v } = own
    const way = v.x * back.x + v.z * back.z > 0.6 ? 1 : -1
    const lead = Math.sqrt(v.x * v.x + v.z * v.z) * PACE * AHEAD
    let least = Infinity
    for (const look of LOOKS) {
      const reach = look ? (look + lead) * way : 0
      const from = this.#from
      from.x = p.x + back.x * reach
      from.y = level + EYE
      from.z = p.z + back.z * reach
      const hit = this.#physics.cast(from, this.#down, EYE + SIGHT, 'solid', this.#ignore)
      if (!hit || hit.distance < EYE - LIP || hit.normal.y < BANK) continue
      least = Math.min(least, hit.distance - EYE)
    }
    return least
  }

  #hoop() {
    const on = this.ring > 0.5
    if (on === this.#hooped) return
    this.#hooped = on
    for (const hoop of this.#hoops) hoop.setEnabled(on)
  }
}
