import { Vector3 } from 'three/webgpu'
import type { View } from '../../camera/rig.ts'
import { clamp, curve, damp, ease, lerp, wrapAngle } from '../../wings/math.ts'
import type { World } from '../../world/world.ts'
import type { Lift } from './lift.ts'
import ways from './ways.json' with { type: 'json' }

const BLEND = 1.7
const PATIENCE = 2.6
const LOW = 0.7
const FACE = { home: -2.44, ward: -1.5 }
const WAYS = 12
const HEAD = 3
const SWING = 6.5
const ROUND = [1.6, 1.25] as const
const SKIN = 1.1
const ASIDE = 0.9
const TOUCH = 0.2
const NEAREST = 0.3
const NEST = ways.places.home.at
const THORNS = { reach: 7.3, top: 57 }
const CHARM = { far: 14.5, lift: 0.13, spin: 0.05, fov: 54 }
const STEADY = { angle: 0.4, lift: 0.3, far: 19, fov: 54 }
const TURN = [-165, -2.35, -110, -2.15, -60, -2.05, -20, -2.1, 9, -2.35, 33, -3.15, 57, -3.52, 81, -3.66, 105, -3.26, 141, -3, 165, -3.22, 189, -3.7, 213, -4.4, 237, -5.2, 261, -5.7, 297, -6.54, 321, -7.15, 345, -7.5, 381, -7.67, 410, -7.88, 441, -7.65] as const
const YARD = [-165, 0.85, -126, 0.75, -92, 0] as const
const RISE = [-165, 0.13, -110, 0.1, -60, 0.2, -20, 0.24, 8, 0.2, 32, 0.08, 70, 0.05, 98, -0.02, 135, -0.13, 190, -0.06, 240, 0.12, 315, 0.2, 365, 0.42, 405, 0.5, 425, 0.36, 441, 0.24] as const
const FAR = [-160, 16, -120, 18, -50, 19, 8, 17, 32, 17.5, 70, 17.5, 98, 19, 190, 19.5, 315, 20, 365, 19, 405, 17, 441, 14] as const

export class Gaze {
  on = false
  #world: World
  #saved: View = 'chase'
  #steady = false
  #away = false
  #age = 0
  #orbit = 0
  #tilt = 0
  #zoom = 1
  #idle = 9
  #reach = 1
  #angle = 0
  #rise = 0
  #far = 15
  #mode = -1
  #fresh = false
  #turned = 0
  #raised = 0
  #pulled = 0
  #time = 1
  #flown = 0
  #high = 0
  #home = FACE.home
  #fov = 50
  #gap = new Vector3()
  #fromLook = new Vector3()
  #eye = new Vector3()
  #look = new Vector3()
  #past = new Vector3()

  constructor(world: World) {
    this.#world = world
  }

  start(from: Lift['from']) {
    const { rig, engine } = this.#world
    const { x, y, z } = engine.ctx.car.position
    this.on = true
    this.#orbit = this.#tilt = 0
    this.#zoom = this.#reach = 1
    this.#idle = 9
    this.#mode = -1
    this.#steady = false
    this.#away = rig.view === 'photo'
    this.#saved = rig.view === 'photo' || rig.view === 'free' ? 'chase' : rig.view
    this.#home = this.#best(FACE[from], x, y + HEAD, z)
    this.#high = 0
    if (this.#away) return
    rig.view = 'free'
    this.#depart()
  }

  #best(face: number, x: number, y: number, z: number) {
    const look = this.#look.set(x, y, z)
    let best = face
    let most = -1
    for (let i = 0; i < WAYS; i++) {
      const turn = (Math.ceil(i / 2) * (i % 2 ? 1 : -1) * Math.PI * 2) / WAYS
      const angle = face + turn
      this.#eye.set(x + Math.sin(angle) * CHARM.far, y + CHARM.lift * CHARM.far, z + Math.cos(angle) * CHARM.far)
      const free = Math.min(1, this.#room(look, this.#eye, CHARM.far)) - Math.abs(turn) * 0.09
      if (free <= most) continue
      most = free
      best = angle
    }
    return best
  }

  #room(look: Vector3, eye: Vector3, far: number) {
    const { physics, rig } = this.#world
    const past = this.#past
    const more = 1 + SKIN / far
    const wide = ASIDE / far
    let free = 1
    for (let side = -1; side < 2; side++) {
      past.lerpVectors(look, eye, more)
      past.x += (eye.z - look.z) * wide * side
      past.z -= (eye.x - look.x) * wide * side
      free = Math.min(free, physics.clearance(look, past, 'camera'), rig.veils.clearance(look, past), this.#thorns(look, past))
    }
    return free * more
  }

  #thorns(look: Vector3, eye: Vector3) {
    if (look.y > THORNS.top) return 1
    const dx = eye.x - look.x
    const dz = eye.z - look.z
    const ox = look.x - NEST[0]
    const oz = look.z - NEST[2]
    const long = dx * dx + dz * dz
    const along = ox * dx + oz * dz
    const apart = ox * ox + oz * oz - THORNS.reach ** 2
    const cut = along * along - long * apart
    if (apart < 0 || along > 0 || cut < 0) return 1
    return Math.min(1, (-along - Math.sqrt(cut)) / long)
  }

  #depart() {
    const { camera, car } = this.#world.engine.ctx
    this.#age = 0
    this.#away = false
    this.#fresh = true
    this.#fov = camera.fov
    camera.getWorldDirection(this.#fromLook).multiplyScalar(9).add(camera.position).sub(car.position)
  }

  #polar(look: Vector3, more: number) {
    const { x, y, z } = this.#world.engine.ctx.camera.position
    const dx = x - look.x
    const dy = y - look.y
    const dz = z - look.z
    const far = Math.max(1, Math.sqrt(dx * dx + dy * dy + dz * dz))
    this.#angle = Math.atan2(dx, dz)
    this.#rise = Math.asin(clamp(dy / far, -0.56, 0.93))
    this.#far = clamp(far / more, 6, 40)
    this.#orbit = this.#tilt = 0
    this.#reach = 1
  }

  stop(sudden = false) {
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
    if (!sudden) rig.glide(1.4, this.#eye, this.#look, fov)
  }

  #aim(dt: number, lift: Lift, plain: boolean) {
    const { trip, here } = lift.griffin
    const mode = lift.stage === 'charm' ? 0 : plain ? 2 : 1
    const charm = mode === 0
    const s = trip.along - trip.first
    if (charm) this.#home += CHARM.spin * dt
    const angle = charm ? this.#home : plain ? here.yaw + STEADY.angle : curve(TURN, s) + (lift.from === 'ward' ? curve(YARD, s) : 0)
    const rise = charm ? CHARM.lift : plain ? STEADY.lift : curve(RISE, s)
    const far = charm ? CHARM.far + trip.near * 2.5 : plain ? STEADY.far : curve(FAR, s)
    if (this.#fresh || mode !== this.#mode) {
      if (this.#fresh && this.#world.rig.still) {
        this.#angle = angle
        this.#rise = rise
        this.#far = far
      }
      this.#turned = wrapAngle(this.#angle - angle)
      this.#raised = this.#rise - rise
      this.#pulled = this.#far - far
      this.#time = this.#fresh || charm ? ROUND[0] + Math.abs(this.#turned) * ROUND[1] : SWING
      this.#flown = 0
      this.#mode = mode
    }
    this.#flown += dt
    const left = 1 - ease(0, this.#time, this.#flown)
    const rate = damp(charm ? 3 : 2.4, dt)
    this.#high += ((charm ? 1.2 * trip.near : 0) - this.#high) * damp(1.4, dt)
    this.#angle += wrapAngle(angle + this.#turned * left - this.#angle) * rate
    this.#rise += (rise + this.#raised * left - this.#rise) * rate
    this.#far += (far + this.#pulled * left - this.#far) * rate
  }

  update(dt: number, lift: Lift) {
    if (!this.on) return
    const { rig, engine, input } = this.#world
    const { camera, car, ground } = engine.ctx
    if (rig.view === 'photo') {
      this.#away = true
      return
    }
    if (rig.view !== 'free') {
      if (!this.#away) this.#steady = !this.#steady
      rig.view = 'free'
      this.#depart()
    }
    if (dt <= 0) return
    this.#age += dt
    const { lookX, lookY, zoom } = input
    this.#idle = lookX || lookY ? 0 : this.#idle + dt
    this.#orbit = wrapAngle(this.#orbit + lookX)
    this.#tilt = clamp(this.#tilt - lookY, -0.5, 0.9)
    this.#zoom = clamp(this.#zoom * zoom, 0.6, 1.6)
    if (this.#idle > PATIENCE) {
      this.#orbit += (0 - this.#orbit) * damp(1.1, dt)
      this.#tilt += (0 - this.#tilt) * damp(1.1, dt)
    }
    const plain = rig.still || this.#steady
    const { trip, here } = lift.griffin
    const { position } = car
    const slim = clamp(1.15 / camera.aspect, 1, 2)
    const more = this.#zoom * (1 + (slim - 1) * 0.55)
    const quick = lift.stage === 'fly' && !plain ? clamp(trip.speed / 22, 0, 1) : 0
    const fov = (plain ? STEADY.fov : CHARM.fov) + quick * 6 + (slim - 1) * 12
    const lead = lift.stage === 'fly' ? 2.6 * quick : 0
    const eye = this.#eye
    const look = this.#look
    look.set(position.x - Math.sin(here.yaw) * lead, position.y + HEAD + this.#high, position.z - Math.cos(here.yaw) * lead)
    if (this.#fresh) this.#polar(look, more)
    this.#aim(dt, lift, plain)
    const angle = this.#angle + this.#orbit
    const rise = clamp(this.#rise + this.#tilt, -0.6, 1.2)
    const far = this.#far * more
    const flat = Math.cos(rise) * far
    eye.set(look.x + Math.sin(angle) * flat, look.y + Math.sin(rise) * far, look.z + Math.cos(angle) * flat)
    const free = this.#room(look, eye, far)
    const reach = clamp(free - SKIN / far, NEAREST, 1)
    this.#reach += (reach - this.#reach) * damp(reach < this.#reach ? 12 : 1.6, dt)
    if (free < 1) this.#reach = clamp(free - TOUCH / far, NEAREST, this.#reach)
    eye.lerpVectors(look, eye, this.#reach)
    if (this.#fresh) this.#gap.copy(camera.position).sub(eye)
    this.#fresh = false
    const blend = rig.still ? 1 : ease(0, BLEND, this.#age)
    if (blend < 1) {
      eye.addScaledVector(this.#gap, 1 - blend)
      camera.position.copy(this.#fromLook).add(position)
      look.lerpVectors(camera.position, look, blend)
    }
    eye.y = Math.max(eye.y, Math.max(ground.height(eye.x, eye.z), ground.water(eye.x, eye.z)) + LOW)
    camera.position.copy(eye)
    camera.fov = lerp(this.#fov, fov, blend)
    camera.up.set(0, 1, 0)
    camera.lookAt(look)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
}
