import { MathUtils, Vector3, type PerspectiveCamera } from 'three/webgpu'
import type { CarState, Frame, Ground } from '../types'
import { Diorama } from './diorama.ts'
import { Spring } from './spring.ts'

export type View = 'chase' | 'close' | 'diorama' | 'hood' | 'photo' | 'free'

const VIEWS = {
  chase: { distance: 7.7, height: 2.75, fov: 49 },
  close: { distance: 5.4, height: 1.95, fov: 53 },
  photo: { distance: 7, height: 1.5, fov: 38 }
}
const CYCLE: View[] = ['chase', 'close', 'diorama', 'hood']
const FAST = 52
const TELEPORT = 16
const MARGIN = 0.4
const HARD = 0.3
const MOURN = 2.6
const LAUNCH = 6

const { clamp, damp, lerp, euclideanModulo, smootherstep } = MathUtils
const turnOf = (angle: number) => euclideanModulo(angle + Math.PI, Math.PI * 2) - Math.PI

export class CameraRig {
  view: View = 'chase'
  still = false
  stretch = 1
  readonly eye = new Vector3()
  readonly target = new Vector3()
  #camera: PerspectiveCamera
  #ground: Ground
  #blocked: (from: Vector3, to: Vector3) => number = () => 1
  #diorama = new Diorama((from, to) => this.#blocked(from, to))
  #yaw = 0
  #orbit = 0
  #tilt = 0
  #zoom = 1
  #touched = -10
  #look = new Vector3()
  #wish = new Vector3()
  #beside = new Vector3()
  #seen = new Vector3()
  #up = new Vector3(0, 1, 0)
  #height = 0
  #rise = 0
  #pace = 0
  #slow = 0
  #incline = 0
  #open = 0
  #fov = 50
  #reach = 1
  #gap = 0
  #shake = 0
  #roll = new Spring(400, 9)
  #dip = new Spring(150, 15)
  #fall = 0
  #flying = false
  #watching = 0
  #wrecked = false
  #spot = new Vector3()
  #grave = new Vector3()
  #shown: View = 'chase'
  #side = 1
  #from = { eye: new Vector3(), target: new Vector3(), fov: 50, at: 0, seconds: 0, tied: false }

  constructor(camera: PerspectiveCamera, ground: Ground) {
    this.#camera = camera
    this.#ground = ground
  }

  set obstacle(test: (from: Vector3, to: Vector3) => number) {
    this.#blocked = test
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
    const photo = this.view === 'photo'
    if (azimuth || polar) this.#touched = time
    this.#orbit = turnOf(this.#orbit + azimuth)
    this.#tilt = clamp(this.#tilt - polar, photo ? -0.3 : -0.22, photo ? 1.35 : 0.95)
    if (zoom !== 1) this.#zoom = clamp(this.#zoom * zoom, photo ? 0.35 : 0.55, photo ? 6 : 2.4)
  }

  kick(force: number) {
    this.#shake = Math.min(1, this.#shake + force)
    if (force > HARD) this.lean((force - HARD) * 2)
  }

  lean(force: number) {
    this.#side = -this.#side
    this.#roll.speed += this.#side * force * 2.3
  }

  glide(seconds: number, eye?: Vector3, target?: Vector3, fov = this.#camera.fov) {
    const from = this.#from
    from.tied = !eye
    from.eye.copy(eye ?? this.#camera.position)
    if (target) from.target.copy(target)
    else this.#camera.getWorldDirection(from.target).multiplyScalar(12).add(this.#camera.position)
    if (from.tied) {
      from.eye.sub(this.#seen)
      from.target.sub(this.#seen)
    }
    from.fov = fov
    from.at = 0
    from.seconds = this.still ? 0 : seconds
  }

  snap(car: CarState) {
    this.#yaw = Math.atan2(-car.forward.x, -car.forward.z)
    this.#orbit = this.#tilt = this.#pace = this.#slow = this.#gap = this.#rise = this.#fall = this.#incline = this.#open = this.#shake = this.#watching = 0
    this.#height = car.position.y
    this.#spot.copy(car.position)
    this.#flying = false
    this.#roll.reset()
    this.#dip.reset()
    this.#from.seconds = 0
    this.#reach = 1
    this.#up.set(0, 1, 0)
    this.#seen.copy(car.position)
    this.#diorama.snap(car)
    this.#place(car, 0)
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
    this.#watching = Math.max(0, this.#watching - dt)
    this.#shake = damp(this.#shake, 0, 7, dt)
    this.#place(car, dt)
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
    if (!lost) {
      const drift = turnOf(heading - facing)
      aim = facing + (flat > 6 && !car.reverse && Math.abs(drift) < 1.9 ? drift * 0.42 : 0)
    } else if (flat > 6 && !car.wrecked && Math.abs(turnOf(heading - this.#yaw)) < 1.4) aim = heading
    this.#gap = turnOf(aim - this.#yaw)
    if (this.view !== 'photo') this.#yaw = turnOf(this.#yaw + this.#gap * (1 - Math.exp(-dt * (lost ? 1.6 : 2.6 + Math.min(speed, 26) * 0.11))))
  }

  #place(car: CarState, dt: number) {
    const wide = clamp(this.#camera.aspect, 0.45, 1)
    const narrow = (1 - wide) * 26
    const upside = car.wrecked === true || this.#watching > 0
    const view = this.view === 'hood' && upside ? 'chase' : this.view
    this.#shown = view
    if (view === 'hood') this.#hood(car, dt)
    else if (view === 'diorama' && !this.#diorama.sheltered) {
      this.#diorama.place(car, this.#height, this.#pace / FAST, (this.stretch / Math.max(wide, 0.62)) * (upside ? 0.8 : 1), dt)
      this.eye.copy(this.#diorama.eye)
      this.target.copy(this.#diorama.target)
      this.#fov = this.#diorama.fov
      return
    } else {
      if (view === 'diorama') this.#diorama.peek(car, this.#height, dt)
      this.#chase(car, view === 'photo' ? 'photo' : view === 'close' ? 'close' : 'chase', dt)
    }
    this.#fov += narrow
  }

  #chase(car: CarState, view: keyof typeof VIEWS, dt: number) {
    const photo = view === 'photo'
    const shape = VIEWS[view]
    const calm = photo || this.still ? 0 : 1
    const pace = Math.min(this.#pace, FAST)
    const angle = this.#yaw + this.#orbit
    const zoom = this.#zoom * (photo ? 1 : this.stretch) * (this.#watching > 0 ? 1.45 : 1)
    const surge = clamp((this.#pace - this.#slow) * 0.13, -1.1, 2) * calm
    const distance = (shape.distance + (photo ? 0 : pace * 0.045) + surge) * zoom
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
      y + shape.height * (0.55 + zoom * 0.45) + Math.sin(this.#tilt) * distance - slope * distance * 0.45,
      spot.z + Math.cos(angle) * flat
    )
    const length = wish.distanceTo(look)
    const clear = this.#blocked(look, wish)
    const reach = clear < 1 ? Math.max(0.16, clear - MARGIN / length) : 1
    this.#reach = reach < this.#reach || dt === 0 ? reach : damp(this.#reach, reach, 3.4, dt)
    if (this.#reach < 1) wish.lerpVectors(look, wish, this.#reach)
    this.#keepUp(wish)
    this.eye.copy(wish)
    this.target.copy(look)
    if (calm) {
      this.eye.y += this.#dip.value * 0.8
      this.target.y += this.#dip.value * 0.45
      this.#keepUp(this.eye)
    }
    this.#fov = shape.fov + calm * (pace * 0.4 + this.#open * 7)
  }

  #hood(car: CarState, dt: number) {
    const { x, y, z, w } = car.quaternion
    const wish = this.#wish.set(2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w))
    this.#beside.crossVectors(car.forward, wish)
    this.eye.copy(car.position).addScaledVector(wish, 1.64).addScaledVector(car.forward, -0.02).addScaledVector(this.#beside, -0.3)
    if (this.still) wish.set(0, 1, 0)
    this.#up.lerp(wish, dt === 0 ? 1 : 1 - Math.exp(-dt * 16)).normalize()
    this.target.copy(this.eye).addScaledVector(car.forward, 20)
    this.target.addScaledVector(this.#up, -2.8).addScaledVector(this.#beside, 0.6)
    this.#fov = 64 + (this.still ? 0 : Math.min(this.#pace, FAST) * 0.3 + this.#open * 6)
  }

  #keepUp(eye: Vector3) {
    const floor = Math.max(this.#ground.height(eye.x, eye.z), this.#ground.water(eye.x, eye.z)) + 0.55
    if (eye.y < floor) eye.y = floor
  }

  #apply(time: number, dt: number) {
    const camera = this.#camera
    camera.position.copy(this.eye)
    this.#look.copy(this.target)
    let fov = this.#fov
    const from = this.#from
    if (from.seconds > 0) {
      from.at += dt / from.seconds
      if (from.at >= 1) from.seconds = 0
      const k = smootherstep(from.at, 0, 1)
      const wish = this.#wish
      wish.copy(from.eye)
      if (from.tied) wish.add(this.#seen)
      camera.position.lerpVectors(wish, this.eye, k)
      wish.copy(from.target)
      if (from.tied) wish.add(this.#seen)
      this.#look.lerpVectors(wish, this.target, k)
      fov = lerp(from.fov, fov, k)
    }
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
  }
}
