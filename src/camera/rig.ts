import { MathUtils, Quaternion, Vector3, type Matrix4, type PerspectiveCamera } from 'three/webgpu'
import { rest } from '../core/rest.ts'
import { felt } from '../physics/felt.ts'
import type { CarState, Frame, Ground } from '../types'
import { bulkOf, leanOf, slant } from './cut.ts'
import { Diorama } from './diorama.ts'
import { Lid } from './lid.ts'
import { LEAST, NEAREST, Shelter } from './shelter.ts'
import { Spring } from './spring.ts'
import { Veils, loadVeils } from './veil.ts'
import { Vista } from './vista.ts'

export type View = 'chase' | 'close' | 'diorama' | 'hood' | 'photo' | 'free'

const VIEWS = {
  chase: { distance: 7.7, height: 2.75, fov: 49 },
  close: { distance: 5.4, height: 1.95, fov: 53 },
  photo: { distance: 7, height: 1.5, fov: 38 }
}
const CYCLE: View[] = ['chase', 'close', 'diorama', 'hood']
const FAST = 52
const WIDEN = 0.26
const RUSH = 5
const TRAIL = 0.02
const SURGE = 1.1
const TELEPORT = 16
const MARGIN = 0.4
const SWIVEL = 4.2
const AWAY = 1.45
const CASCADE = 2.5
const FLOAT = 0.55
const SKIM = 0.2
const GLANCES = [0.05, 0.1]
const FARTHEST = 4
const SLENDER = 0.7
const BROAD = 0.39
const LOFT = 2
const HARD = 0.3
const AWE = 0.3
const MOURN = 2.6
const LAUNCH = 6
const EBB = 7
const GRAND = { further: 0.2, wider: 6, lower: 0.55 }
const FILM = 0.12
const WALK = 5
const SIDES = [-1, 0, 1]
const SEAT = new Vector3(-0.3, 1.66, -0.05)
const GAZE = new Vector3(0.6, -2.7, -20)
const FRONT = new Vector3(-0.3, 1.72, -0.5)
const LEVEL = new Vector3(0.6, -2, -20)
const SKYWARD = new Vector3(0, 1, 0)
const TURN = 1.7
const WIDEST = 100
const HANDS = {
  drive: { low: -0.22, high: 0.95, near: 0.55, far: 2.4 },
  photo: { low: -0.3, high: 1.35, near: 0.35, far: 6 },
  seat: { low: -0.5, high: 0.5, near: 0.6, far: 1.2 }
}
const NOD = 0.5
const NECK = 9
const BROW = 0.12
const UPWARD = 0.2
const MINDFUL = 0.3
const CRANE = 2.6
const PAN = 2.2
const SHARE = 0.5
const ASIDE = 0.42
const ABOVE = [0.22, 0.36]
const BEHIND = [1.2, 2]

const { clamp, damp, lerp, euclideanModulo, smootherstep } = MathUtils
const turnOf = (angle: number) => euclideanModulo(angle + Math.PI, Math.PI * 2) - Math.PI
const handOf = (view: View): keyof typeof HANDS => (view === 'photo' ? 'photo' : view === 'hood' ? 'seat' : 'drive')

export class CameraRig {
  view: View = 'chase'
  still = false
  stretch = 1
  cabin: Matrix4 | null = null
  tide: (x: number, z: number) => number
  readonly eye = new Vector3()
  readonly target = new Vector3()
  readonly veils = new Veils()
  #camera: PerspectiveCamera
  #ground: Ground
  #solid: (from: Vector3, to: Vector3) => number = () => 1
  #blocked = (from: Vector3, to: Vector3) => Math.min(this.#solid(from, to), this.veils.clearance(from, to))
  #lid = new Lid(
    this.veils,
    (from, to) => this.#solid(from, to),
    (x, z) => this.#ground.height(x, z),
    (x, y, z) => this.#floor(x, y, z)
  )
  #diorama = new Diorama(
    this.#lid,
    (from, to) => this.#blocked(from, to),
    (x, z) => this.#ground.height(x, z)
  )
  #vista = new Vista()
  #shelter = new Shelter(
    this.veils,
    (from, to) => this.#solid(from, to),
    (x, z) => this.#ground.height(x, z)
  )
  #yaw = 0
  #orbit = 0
  #tilt = 0
  #zooms = { drive: 1, photo: 1, seat: 1 }
  #touched = -10
  #look = new Vector3()
  #wish = new Vector3()
  #origin = new Vector3()
  #probe = new Vector3()
  #seen = new Vector3()
  #up = new Vector3(0, 1, 0)
  #lean = new Vector3(0, 1, 0)
  #height = 0
  #rise = 0
  #pace = 0
  #slow = 0
  #incline = 0
  #open = 0
  #fov = 50
  #reach = 1
  #back = 1
  #perch = 0
  #inside = false
  #gap = 0
  #swivel = 0
  #shake = 0
  #awe = 0
  #minded = 0
  #nearest = Infinity
  #upward = 0
  #notice = new Vector3()
  #scene = new Vector3()
  #staged = 0
  #since = 0
  #crane = 0
  #ready = 0
  #high = 0
  #aside = 0
  #tall = ABOVE[0]
  #facing = false
  #roll = new Spring(400, 9)
  #dip = new Spring(150, 15)
  #fall = 0
  #flying = false
  #watching = 0
  #wrecked = false
  #spot = new Vector3()
  #pose = new Quaternion()
  #afloat = false
  #trail = new Vector3()
  #grave = new Vector3()
  #shown: View = 'chase'
  #side = 1
  readonly #flow = new Vector3()
  readonly #held = new Vector3()
  readonly #was = new Vector3()
  #from = { eye: new Vector3(), target: new Vector3(), flow: new Vector3(), fov: 50, at: 0, spent: 0, seconds: 0, tied: false }

  constructor(camera: PerspectiveCamera, ground: Ground) {
    this.#camera = camera
    this.#ground = ground
    this.tide = (x, z) => ground.water(x, z)
    if (typeof document === 'object') void loadVeils(this.veils, rest)
  }

  set obstacle(test: (from: Vector3, to: Vector3) => number) {
    this.#solid = test
  }

  cycle() {
    this.view = CYCLE[(CYCLE.indexOf(this.view) + 1) % CYCLE.length]
    this.#orbit = this.#tilt = 0
    this.glide(0.55)
  }

  look(azimuth: number, polar: number, zoom: number, time: number) {
    if (this.view === 'diorama') {
      this.#diorama.turn(azimuth, polar, zoom)
      return
    }
    if (this.view === 'free') return
    const hand = handOf(this.view)
    const { low, high, near, far } = HANDS[hand]
    if (azimuth || polar) {
      this.#touched = time
      this.#vista.leave()
    }
    this.#orbit = hand === 'seat' ? clamp(this.#orbit + azimuth, -TURN, TURN) : turnOf(this.#orbit + azimuth)
    this.#tilt = clamp(this.#tilt - polar, low, high)
    if (zoom !== 1) this.#zooms[hand] = clamp(this.#zooms[hand] * zoom, near, far)
  }

  kick(force: number) {
    force *= felt.share
    this.#shake = Math.min(1, Math.hypot(this.#shake, force))
    if (force <= HARD) return
    this.lean((force - HARD) * 2)
    this.#awe = Math.max(this.#awe, clamp((force - HARD) / 0.35, 0, 1))
  }

  heed({ x, y, z }: { x: number; y: number; z: number }) {
    const far = this.#before(x, z, this.#yaw + this.#orbit)
    if (far > this.#nearest || far === Infinity) return
    this.#nearest = far
    this.#notice.set(x, y, z)
    this.#minded = MINDFUL
  }

  survey({ x, y, z }: { x: number; y: number; z: number }, high: number, aside: number, dt: number, facing = false) {
    const k = this.#crane < 0.02 ? 1 : 1 - Math.exp(-PAN * dt)
    this.#scene.lerp(this.#probe.set(x, y, z), k)
    this.#high += (high - this.#high) * k
    this.#aside += (aside - this.#aside) * k
    this.#tall += (ABOVE[facing ? 1 : 0] - this.#tall) * k
    this.#staged = MINDFUL
    this.#facing = facing
  }

  #regard(share: number) {
    const { eye, target } = this
    const { x, y, z } = this.#scene
    const flat = Math.hypot(target.x - eye.x, target.z - eye.z)
    const far = Math.hypot(x - eye.x, z - eye.z)
    if (flat < 0.5 || far < 0.5) return
    const own = Math.atan2(target.x - eye.x, target.z - eye.z)
    const low = Math.atan2(target.y - eye.y, flat)
    const gap = turnOf(Math.atan2(x - eye.x, z - eye.z) - own)
    share *= 1 - smootherstep(Math.abs(gap), BEHIND[0], BEHIND[1])
    const side = ASIDE * clamp(this.#camera.aspect / 1.6, 0.35, 1)
    const turn = own + clamp(gap * SHARE, -side, side) * share
    const rise = low + clamp((Math.atan2(y - eye.y, far) - low) * SHARE, -this.#tall, this.#tall) * share
    target.set(eye.x + Math.sin(turn) * flat, eye.y + Math.tan(rise) * flat, eye.z + Math.cos(turn) * flat)
  }

  #before(x: number, z: number, yaw: number) {
    const dx = x - this.eye.x
    const dz = z - this.eye.z
    const flat = Math.hypot(dx, dz)
    return -Math.sin(yaw) * dx - Math.cos(yaw) * dz < flat * 0.7 ? Infinity : flat
  }

  #heeding(yaw: number) {
    if (this.#minded <= 0 || this.still) return 0
    const { x, y, z } = this.#notice
    return clamp((y - this.eye.y) / Math.max(this.#before(x, z, yaw), 1) - BROW, 0, UPWARD)
  }

  lean(force: number) {
    this.#side = -this.#side
    this.#roll.speed += this.#side * force * 2.3
  }

  glide(seconds: number, eye?: Vector3, target?: Vector3, fov = this.#camera.fov, tied = !eye) {
    const from = this.#from
    from.tied = tied
    from.eye.copy(eye ?? this.#camera.position)
    if (target) from.target.copy(target)
    else this.#camera.getWorldDirection(from.target).multiplyScalar(12).add(this.#camera.position)
    from.flow.set(0, 0, 0)
    if (from.tied) {
      from.eye.sub(this.#held)
      from.target.sub(this.#held)
      if (!eye) from.flow.copy(this.#flow)
    }
    from.fov = fov
    from.at = from.spent = 0
    from.seconds = this.still ? 0 : seconds
  }

  snap(car: CarState) {
    this.#yaw = Math.atan2(-car.forward.x, -car.forward.z)
    this.#orbit = this.#tilt = this.#pace = this.#slow = this.#gap = this.#rise = this.#fall = this.#incline = this.#open = this.#shake = this.#awe = this.#watching = this.#minded = this.#upward = this.#staged = this.#crane = this.#ready = 0
    this.#height = car.position.y
    this.#spot.copy(car.position)
    this.#flying = false
    this.#roll.reset()
    this.#dip.reset()
    this.#from.seconds = 0
    this.#reach = 1
    this.#shelter.reset()
    this.#back = 1
    this.#swivel = 0
    this.#up.set(0, 1, 0)
    this.#seen.copy(car.position)
    this.#pose.copy(car.quaternion)
    this.#afloat = car.afloat === true
    this.#diorama.snap(car)
    this.#lid.reset()
    this.#vista.arrive(car, this.still)
    this.#place(car, 0)
    if (this.#diorama.sheltered) this.#place(car, 0)
    this.#apply(0, 0)
  }

  update(frame: Frame, car: CarState) {
    if (this.view === 'free') return
    const { dt, time } = frame
    if (dt <= 0) return
    const speed = car.velocity.length()
    if (car.position.distanceTo(this.#seen) > TELEPORT + speed * dt * 3) {
      const { view } = this
      this.snap(car)
      this.view = view
    }
    this.#seen.copy(car.position)
    this.#pose.copy(car.quaternion)
    this.#afloat = car.afloat === true
    this.#mourn(car)
    this.#follow(car, speed, dt)
    const mourned = this.#watching > 0
    if (mourned) this.#spot.lerp(this.#grave, 1 - Math.exp(-dt * 9))
    else this.#spot.copy(car.position)
    if (mourned && !this.still) this.#yaw = turnOf(this.#yaw + dt * 0.3 * this.#side)
    if (this.view !== 'photo' && time - this.#touched > 1.6 && speed > 3) {
      this.#orbit = damp(this.#orbit, 0, 1.6, dt)
      this.#tilt = damp(this.#tilt, 0, 1.6, dt)
    }
    this.#vista.step(car, this.#from.seconds > 0, dt)
    this.#watching = Math.max(0, this.#watching - dt)
    this.#minded -= dt
    this.#staged -= dt
    if (this.#staged <= 0) this.#since = time
    this.#ready = damp(this.#ready, this.#staged > 0 && this.#touched <= this.#since ? 1 : 0, CRANE, dt)
    this.#crane = damp(this.#crane, this.#ready, CRANE, dt)
    this.#shake = damp(this.#shake, 0, 7, dt)
    this.#place(car, dt)
    this.#nearest = Infinity
    this.#apply(time, dt)
  }

  #mourn(car: CarState) {
    const wrecked = car.wrecked === true
    if (wrecked && !this.#wrecked) {
      this.#watching = MOURN
      this.#grave.copy(car.position)
      this.#grave.y += 0.5
      this.kick(0.75)
    }
    if (!wrecked) this.#watching = 0
    this.#wrecked = wrecked
  }

  #follow(car: CarState, speed: number, dt: number) {
    const { forward, velocity } = car
    const gone = this.#watching > 0
    if (gone) speed = 0
    const up = 1 - 2 * (car.quaternion.x ** 2 + car.quaternion.z ** 2)
    this.#pace = damp(this.#pace, speed, 3, dt)
    this.#slow = damp(this.#slow, speed, 1.6, dt)
    this.#open = damp(this.#open, car.boost ? 1 : 0, car.boost ? 5 : 2.4, dt)
    this.#rise = damp(this.#rise, gone ? 0 : velocity.y, car.airborne ? 0.8 : 3, dt)
    this.#height += this.#rise * dt
    if (gone) this.#height = damp(this.#height, this.#grave.y, 6, dt)
    else {
      this.#height = damp(this.#height, car.position.y, car.airborne ? 4.5 : 8, dt)
      this.#height = clamp(this.#height, car.position.y - 2.6, car.position.y + 1.8)
    }
    this.#incline = damp(this.#incline, car.airborne || up < 0.6 ? 0 : forward.y, 2.6, dt)

    if (car.airborne && !this.#flying && velocity.y > LAUNCH) this.#dip.speed -= 1.1
    if (car.airborne) this.#fall = Math.min(this.#fall, velocity.y)
    else {
      if (this.#flying && this.#fall < -3) this.#dip.speed -= Math.min(5.5, -this.#fall * 0.2)
      this.#fall = 0
    }
    this.#flying = car.airborne
    this.#dip.step(dt)
    this.#roll.step(dt)

    const flat = Math.hypot(velocity.x, velocity.z)
    const heading = Math.atan2(-velocity.x, -velocity.z)
    const facing = Math.atan2(-forward.x, -forward.z)
    const lost = car.airborne || up < 0.55 || car.wrecked === true
    let aim = this.#yaw
    if (this.#staged > 0 && this.#facing) aim = Math.atan2(car.position.x - this.#scene.x, car.position.z - this.#scene.z)
    else if (!lost) {
      const drift = turnOf(heading - facing)
      aim = facing + (flat > 6 && !car.reverse && Math.abs(drift) < 1.9 ? drift * 0.42 : 0)
    } else if (flat > 6 && !car.wrecked && Math.abs(turnOf(heading - this.#yaw)) < 1.4) aim = heading
    this.#gap = turnOf(aim - this.#yaw)
    this.#awe = this.still ? 0 : damp(this.#awe, 0, 1.4, dt)
    this.#back = damp(this.#back, gone ? AWAY : 1 + this.#awe * AWE, gone ? 22 : 9, dt)
    const pull = lost ? 1.6 : 2.6 + Math.min(speed, 26) * 0.11
    this.#swivel = damp(this.#swivel, clamp(this.#gap * pull, -SWIVEL, SWIVEL), 14, dt)
    if (this.view !== 'photo') this.#yaw = turnOf(this.#yaw + this.#swivel * dt)
  }

  #place(car: CarState, dt: number) {
    const upside = car.wrecked === true || this.#watching > 0
    const view = this.view === 'hood' && upside ? 'chase' : this.view
    const hand = handOf(view)
    const held = handOf(this.#shown)
    if (hand !== held) {
      this.#zooms.photo = this.#zooms.drive
      if (hand !== 'photo' || held === 'seat') this.#orbit = this.#tilt = 0
    }
    if (view === 'diorama') {
      if (this.#shown !== view) this.#diorama.snap(car)
      this.#lid.watch(car, this.#camera.aspect)
    }
    this.#shown = view
    const { sheltered, early } = this.#diorama
    if (view === 'diorama' && sheltered !== this.#inside && dt > 0) this.glide(sheltered && !early ? 0.4 : 0.7)
    this.#inside = sheltered
    if (view === 'hood') this.#hood(car, dt)
    else if (view === 'diorama' && !sheltered) {
      this.#diorama.place(car, this.#height, this.#pace / FAST, this.#away(), dt)
      this.eye.copy(this.#diorama.eye)
      this.target.copy(this.#diorama.target)
      this.#fov = this.#diorama.fov
      return
    } else {
      if (view === 'diorama') this.#diorama.peek(car, this.#height, this.#pace / FAST, this.#away(), dt)
      this.#chase(car, view === 'photo' ? 'photo' : view === 'close' ? 'close' : 'chase', dt)
    }
  }

  #upright(roomy: boolean) {
    const wide = clamp(this.#camera.aspect, 0.45, 1)
    const more = (1 - wide) * 26
    return roomy ? Math.max(more, (Math.atan(BROAD / wide) * 360) / Math.PI - VIEWS.chase.fov) : more
  }

  #chase(car: CarState, view: keyof typeof VIEWS, dt: number) {
    const photo = view === 'photo'
    const shape = VIEWS[view]
    const calm = photo || this.still ? 0 : 1
    const pace = Math.min(this.#pace, FAST)
    const angle = this.#yaw + this.#orbit
    const slim = photo ? 0 : 1 - clamp(this.#camera.aspect, 0.45, 1)
    const vista = photo ? 0 : this.#vista.share
    const grand = vista * (1 - slim / 0.55)
    const fov = shape.fov + this.#upright(!photo) + grand * GRAND.wider
    const zoom = (photo ? this.#zooms.photo : this.#zooms.drive * this.stretch) * this.#back * (1 + slim * SLENDER + grand * GRAND.further)
    const surge = clamp((this.#pace - this.#slow) * 0.1, -0.8, SURGE) * calm
    const distance = (shape.distance + (photo ? 0 : pace * TRAIL) + surge) * zoom
    const flat = Math.cos(this.#tilt) * distance
    const slope = photo ? 0 : this.#incline
    const y = photo ? car.position.y : this.#height
    const spot = this.#spot
    const look = this.#look.set(spot.x, y + (photo ? 0.9 : 1.3) + slope * 1.6, spot.z)
    if (!photo) {
      const ahead = pace * 0.05 * Math.cos(this.#orbit)
      look.x -= Math.sin(this.#yaw) * ahead
      look.z -= Math.cos(this.#yaw) * ahead
    }
    const wish = this.#wish.set(
      spot.x + Math.sin(angle) * flat,
      y + shape.height * (0.55 + zoom * 0.45) + slim * LOFT - grand * GRAND.lower + Math.sin(this.#tilt) * distance - slope * distance * 0.45,
      spot.z + Math.cos(angle) * flat
    )
    const crane = photo ? 0 : this.#crane
    if (crane > 0.001) {
      wish.x += Math.cos(angle) * this.#aside * crane
      wish.y += this.#high * crane
      wish.z -= Math.sin(angle) * this.#aside * crane
    }
    this.eye.copy(photo ? this.#shorten(wish, dt) : this.#hide(wish, fov, car, dt))
    this.target.copy(look)
    if (crane > 0.001) this.#regard(crane)
    if (vista > 0) this.#vista.lift(this.eye, this.target, fov)
    if (calm) {
      this.eye.y += this.#dip.value * 0.8
      this.target.y += this.#dip.value * 0.45
    }
    this.#upward = photo ? 0 : damp(this.#upward, this.#heeding(angle) * (1 - crane), 2.4, dt)
    this.target.y += this.#upward * distance
    this.#keepUp(this.eye, dt)
    this.#fov = fov + calm * (pace * WIDEN + this.#open * RUSH)
  }

  #away() {
    return (this.stretch / clamp(this.#camera.aspect, 0.62, 1)) * (1.45 - this.#back * 0.45)
  }

  #hide(wish: Vector3, fov: number, car: CarState, dt: number) {
    this.#origin.copy(this.#spot).y += 1.3
    const tall = Math.tan((fov * Math.PI) / 360)
    return this.#shelter.step(this.#origin, wish, car, this.#swivel, tall, this.#camera.aspect, dt, this.#watching > 0)
  }

  #shorten(wish: Vector3, dt: number) {
    const from = this.#origin.copy(this.#spot)
    from.y += 1.3
    const far = wish.distanceTo(from)
    const room = this.#blocked(from, wish) * far
    const reach = room < far ? Math.min(1, Math.max(NEAREST, room - MARGIN) / far) : 1
    this.#reach = dt === 0 ? reach : damp(this.#reach, reach, reach < this.#reach ? 10 : 3.4, dt)
    return wish.lerpVectors(from, this.#probe.copy(wish), this.#reach)
  }

  #hood(car: CarState, dt: number) {
    const { cabin, eye, target } = this
    const up = this.#wish.set(0, 1, 0)
    const slim = clamp((1 - this.#camera.aspect) * 2, 0, 1)
    eye.lerpVectors(SEAT, FRONT, slim)
    target.lerpVectors(GAZE, LEVEL, slim)
    target.y += Math.tan(this.#tilt) * target.z
    target.applyAxisAngle(SKYWARD, this.#orbit)
    if (cabin) {
      eye.applyMatrix4(cabin)
      this.#lean.lerp(this.#probe.copy(up).transformDirection(cabin), dt === 0 ? 1 : 1 - Math.exp(-dt * NECK))
      if (!this.still) up.set(this.#lean.x * NOD, 1, this.#lean.z * NOD)
      target.y -= up.z * target.z
    }
    eye.applyQuaternion(car.quaternion).add(car.position)
    target.applyQuaternion(car.quaternion).add(eye)
    if (!this.still) up.applyQuaternion(car.quaternion)
    this.#up.lerp(up, dt === 0 ? 1 : 1 - Math.exp(-dt * 16)).normalize()
    this.#fov = Math.min(WIDEST, ((cabin ? 52 : 64) + this.#upright(true)) * this.#zooms.seat + (this.still ? 0 : Math.min(this.#pace, FAST) * 0.3 + this.#open * 6))
  }

  #keepUp(eye: Vector3, dt: number) {
    const trail = this.#trail
    const floor = this.#floor(eye.x, eye.y, eye.z)
    let need = floor + FLOAT - eye.y
    if (dt > 0)
      for (const ahead of GLANCES) {
        const k = Math.min(ahead / dt, FARTHEST / (eye.distanceTo(trail) + 1e-6))
        const y = eye.y + (eye.y - trail.y) * k
        need = Math.max(need, this.#floor(eye.x + (eye.x - trail.x) * k, y, eye.z + (eye.z - trail.z) * k) + FLOAT - y)
      }
    trail.copy(eye)
    need = Math.max(0, need)
    this.#perch = dt === 0 ? need : damp(this.#perch, need, need > this.#perch ? 16 : 6, dt)
    eye.y = Math.max(eye.y + this.#perch, floor + SKIM)
  }

  #floor(x: number, y: number, z: number) {
    const water = this.tide(x, z)
    return Math.max(this.#ground.height(x, z), water < y + CASCADE ? water : -Infinity)
  }

  #apply(time: number, dt: number) {
    const camera = this.#camera
    camera.position.copy(this.eye)
    this.#look.copy(this.target)
    let fov = this.#fov
    const from = this.#from
    if (from.seconds > 0) {
      from.at += dt / from.seconds
      from.spent += dt
      if (from.at >= 1) from.seconds = 0
      const k = smootherstep(from.at, 0, 1)
      const wish = this.#wish
      wish.copy(from.eye).addScaledVector(from.flow, (1 - Math.exp(-from.spent * EBB)) / EBB)
      if (from.tied) wish.add(this.#seen)
      camera.position.lerpVectors(wish, this.eye, k)
      wish.copy(from.target)
      wish.addScaledVector(from.flow, (1 - Math.exp(-from.spent * EBB)) / EBB)
      if (from.tied) wish.add(this.#seen)
      this.#look.lerpVectors(wish, this.target, k)
      fov = lerp(from.fov, fov, k)
    }
    this.#probe.copy(camera.position).sub(this.#seen)
    if (dt > 0) this.#flow.copy(this.#probe).sub(this.#was).divideScalar(dt)
    else this.#flow.set(0, 0, 0)
    this.#was.copy(this.#probe)
    this.#held.copy(this.#seen)
    const hood = this.#shown === 'hood'
    if (hood) camera.up.copy(this.#up)
    else camera.up.set(0, 1, 0)
    camera.lookAt(this.#look)
    if (!this.still) {
      const far = this.view === 'diorama' ? 0.5 : 1
      const swing = hood || this.view === 'photo' ? 0 : clamp(this.#gap * 0.085 * Math.min(1, this.#pace / 20), -0.05, 0.05)
      const roll = (swing + this.#roll.value) * far
      if (Math.abs(roll) > 1e-4) camera.rotateZ(roll)
      if (this.#shake > 0.003) {
        const strength = this.#shake * this.#shake * 0.05 * far
        camera.rotateX((Math.sin(time * 71) + Math.sin(time * 43 + 2)) * strength * 0.5)
        camera.rotateY((Math.sin(time * 59 + 1) + Math.sin(time * 37)) * strength * 0.5)
      }
    }
    camera.fov = dt === 0 || from.seconds > 0 ? fov : damp(camera.fov, fov, 9, dt)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    if (this.#shown === 'diorama' && !this.#inside) return this.#lid.over(camera, this.#seen, this.#diorama.veiled, dt)
    this.#lid.reset()
    if (this.#shown !== 'hood' && this.#shown !== 'photo') this.#slice()
  }

  #slice() {
    const camera = this.#camera
    const { position, aspect } = camera
    const e = camera.matrixWorld.elements
    const { x, y, z } = this.#seen
    const dx = x - position.x
    const dz = z - position.z
    const flat = Math.hypot(dx, dz)
    if (flat < 0.5) return
    const lean = leanOf(Math.asin(clamp(e[9], -1, 1)))
    const nx = (dx / flat) * Math.cos(lean)
    const ny = -Math.sin(lean)
    const nz = (dz / flat) * Math.cos(lean)
    const tall = Math.tan((camera.fov * Math.PI) / 360)
    let deep = Math.min(this.#shelter.deep, nx * dx + ny * (y - position.y) + nz * dz + bulkOf(this.#pose, nx, ny, nz, this.#afloat))
    for (const side of SIDES) {
      const bx = e[0] * tall * aspect * side - e[4] * tall - e[8]
      const by = e[1] * tall * aspect * side - e[5] * tall - e[9]
      const bz = e[2] * tall * aspect * side - e[6] * tall - e[10]
      if (by > -0.05) continue
      const toward = nx * bx + ny * by + nz * bz
      const end = deep / toward
      let near = 0
      let room = position.y - this.#floor(position.x, position.y, position.z) - FILM
      for (let k = 1; k <= WALK && room > 0; k++) {
        const far = (end * k) / WALK
        const left = position.y + by * far - this.#floor(position.x + bx * far, position.y, position.z + bz * far) - FILM
        if (left < 0) deep = (near + ((far - near) * room) / (room - left)) * toward
        near = far
        room = left
      }
    }
    if (deep > LEAST) slant(camera, nx, ny, nz, deep)
  }
}
