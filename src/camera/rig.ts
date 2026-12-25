import { MathUtils, Vector3, type PerspectiveCamera } from 'three/webgpu'
import type { CarState, Frame, Ground } from '../types'

export type View = 'chase' | 'close' | 'hood' | 'photo' | 'free'

const VIEWS = {
  chase: { distance: 7.6, height: 2.5, fov: 50 },
  close: { distance: 5.5, height: 1.8, fov: 54 },
  photo: { distance: 7, height: 1.5, fov: 38 }
}
const CYCLE: View[] = ['chase', 'close', 'hood']
const UP = new Vector3(0, 1, 0)

const turnOf = (angle: number) => MathUtils.euclideanModulo(angle + Math.PI, Math.PI * 2) - Math.PI

export class CameraRig {
  view: View = 'chase'
  still = false
  stretch = 1
  readonly eye = new Vector3()
  readonly target = new Vector3()
  #camera: PerspectiveCamera
  #ground: Ground
  #blocked: (from: Vector3, to: Vector3) => number = () => 1
  #yaw = 0
  #orbit = 0
  #tilt = 0
  #zoom = 1
  #touched = -10
  #look = new Vector3()
  #wish = new Vector3()
  #shake = 0
  #speed = 0
  #fov = 50
  #reach = 1
  #roll = 0
  #last = 0
  #from = { eye: new Vector3(), target: new Vector3(), fov: 50, at: 0, seconds: 0 }

  constructor(camera: PerspectiveCamera, ground: Ground) {
    this.#camera = camera
    this.#ground = ground
  }

  set obstacle(test: (from: Vector3, to: Vector3) => number) {
    this.#blocked = test
  }

  cycle() {
    this.view = CYCLE[(CYCLE.indexOf(this.view) + 1) % CYCLE.length]
    this.glide(0.5)
  }

  look(azimuth: number, polar: number, zoom: number, time: number) {
    if (azimuth || polar) this.#touched = time
    this.#orbit = turnOf(this.#orbit + azimuth)
    this.#tilt = MathUtils.clamp(this.#tilt - polar, this.view === 'photo' ? -0.3 : -0.22, this.view === 'photo' ? 1.35 : 0.95)
    if (zoom !== 1) this.#zoom = MathUtils.clamp(this.#zoom * zoom, this.view === 'photo' ? 0.35 : 0.55, this.view === 'photo' ? 6 : 2.4)
  }

  kick(force: number) {
    this.#shake = Math.min(1, this.#shake + force)
  }

  glide(seconds: number, eye?: Vector3, target?: Vector3, fov = this.#camera.fov) {
    const from = this.#from
    from.eye.copy(eye ?? this.#camera.position)
    if (target) from.target.copy(target)
    else this.#camera.getWorldDirection(from.target).multiplyScalar(12).add(from.eye)
    from.fov = fov
    from.at = 0
    from.seconds = this.still ? 0 : seconds
  }

  snap(car: CarState) {
    this.#yaw = Math.atan2(-car.forward.x, -car.forward.z)
    this.#orbit = this.#tilt = this.#speed = this.#roll = 0
    this.#from.seconds = 0
    this.#reach = 1
    this.#place(car, 0)
    this.eye.copy(this.#wish)
    this.target.copy(this.#look)
    this.#apply(0, 0)
  }

  update(frame: Frame, car: CarState) {
    if (this.view === 'free') return
    const { dt, time } = frame
    const speed = car.velocity.length()
    const photo = this.view === 'photo'
    this.#speed = MathUtils.damp(this.#speed, speed, 3, dt)
    if (!photo && time - this.#touched > 1.6 && speed > 3) {
      this.#orbit = MathUtils.damp(this.#orbit, 0, 1.6, dt)
      this.#tilt = MathUtils.damp(this.#tilt, 0, 1.6, dt)
    }
    const facing = Math.atan2(-car.forward.x, -car.forward.z)
    const pull = car.airborne ? 0.8 : 2.3 + Math.min(speed, 20) * 0.12
    if (!photo) this.#yaw += turnOf(facing - this.#yaw) * (1 - Math.exp(-dt * pull))
    const swing = dt > 0 ? MathUtils.clamp((turnOf(facing - this.#last) / dt) * Math.min(speed, 26) * 0.0011, -0.045, 0.045) : 0
    this.#last = facing
    this.#roll = MathUtils.damp(this.#roll, photo || this.still ? 0 : swing, 2.4, dt)
    this.#place(car, dt)
    const stiff = this.view === 'hood' || photo
    this.eye.lerp(this.#wish, stiff ? 1 - Math.exp(-dt * 26) : 1 - Math.exp(-dt * 11))
    this.target.lerp(this.#look, stiff ? 1 - Math.exp(-dt * 26) : 1 - Math.exp(-dt * 16))
    if (this.view === 'hood') {
      this.eye.copy(this.#wish)
      this.target.copy(this.#look)
    }
    this.#shake = MathUtils.damp(this.#shake, 0, 6, dt)
    this.#apply(time, dt)
  }

  #place(car: CarState, dt: number) {
    const speed = this.#speed
    if (this.view === 'hood') {
      this.#wish.copy(car.position).addScaledVector(car.forward, 0.98)
      this.#wish.y += 1.4
      this.#look.copy(this.#wish).addScaledVector(car.forward, 20)
      this.#look.y -= 0.9
      this.#fov = 62 + Math.min(speed, 45) * 0.25
      return
    }
    const photo = this.view === 'photo'
    const shape = VIEWS[photo ? 'photo' : this.view === 'close' ? 'close' : 'chase']
    const angle = this.#yaw + this.#orbit
    const zoom = this.#zoom * (photo ? 1 : this.stretch)
    const distance = (shape.distance + Math.min(speed, 45) * 0.045) * zoom
    const flat = Math.cos(this.#tilt) * distance
    this.#look.copy(car.position)
    this.#look.y += photo ? 0.9 : 1.28
    if (!photo) this.#look.addScaledVector(car.forward, Math.min(speed, 30) * 0.055 * Math.cos(this.#orbit))
    this.#wish.set(car.position.x + Math.sin(angle) * flat, car.position.y + shape.height * (0.55 + zoom * 0.45) + Math.sin(this.#tilt) * distance, car.position.z + Math.cos(angle) * flat)
    const clear = this.#blocked(this.#look, this.#wish)
    const reach = clear < 1 ? Math.max(0.2, clear - 0.05) : 1
    this.#reach = reach < this.#reach || dt === 0 ? reach : MathUtils.damp(this.#reach, reach, 3, dt)
    if (this.#reach < 1) this.#wish.lerpVectors(this.#look, this.#wish, this.#reach)
    const floor = Math.max(this.#ground.height(this.#wish.x, this.#wish.z), this.#ground.water(this.#wish.x, this.#wish.z)) + 0.5
    if (this.#wish.y < floor) this.#wish.y = floor
    this.#fov = shape.fov + (photo ? 0 : Math.min(speed, 45) * 0.36 + (car.boost ? 5 : 0))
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
      const k = MathUtils.smootherstep(from.at, 0, 1)
      camera.position.lerpVectors(from.eye, this.eye, k)
      this.#look.lerpVectors(from.target, this.target, k)
      fov = MathUtils.lerp(from.fov, fov, k)
    }
    if (this.#shake > 0.002 && !this.still) {
      const strength = this.#shake * 0.16
      camera.position.x += Math.sin(time * 61) * strength
      camera.position.y += Math.sin(time * 73 + 1) * strength
    }
    camera.up.copy(UP)
    if (Math.abs(this.#roll) > 0.0004) {
      camera.up.x = Math.cos(this.#yaw) * Math.sin(this.#roll)
      camera.up.z = -Math.sin(this.#yaw) * Math.sin(this.#roll)
      camera.up.y = Math.cos(this.#roll)
    }
    camera.lookAt(this.#look)
    camera.fov = dt === 0 ? fov : MathUtils.damp(camera.fov, fov, 5, dt)
    camera.updateProjectionMatrix()
  }
}
