import { MathUtils, Vector3, type PerspectiveCamera } from 'three/webgpu'
import type { CarState, Frame, Ground } from '../types'

export type View = 'chase' | 'close' | 'hood' | 'free'

const VIEWS: Record<'chase' | 'close', { distance: number; height: number; fov: number }> = {
  chase: { distance: 7.6, height: 2.55, fov: 50 },
  close: { distance: 5.6, height: 1.85, fov: 54 }
}

export class CameraRig {
  view: View = 'chase'
  readonly eye = new Vector3()
  readonly target = new Vector3()
  still = false
  #camera: PerspectiveCamera
  #ground: Ground
  #yaw = 0
  #orbit = 0
  #tilt = 0
  #zoom = 1
  #touched = -10
  #look = new Vector3()
  #wish = new Vector3()
  #side = new Vector3()
  #shake = 0
  #speed = 0
  #blocked: (from: Vector3, to: Vector3) => number = () => 1

  constructor(camera: PerspectiveCamera, ground: Ground) {
    this.#camera = camera
    this.#ground = ground
  }

  set obstacle(test: (from: Vector3, to: Vector3) => number) {
    this.#blocked = test
  }

  drag(dx: number, dy: number, time: number) {
    this.#orbit = MathUtils.euclideanModulo(this.#orbit - dx * 0.0052 + Math.PI, Math.PI * 2) - Math.PI
    this.#tilt = MathUtils.clamp(this.#tilt + dy * 0.0036, -0.24, 0.95)
    this.#touched = time
  }

  zoom(amount: number) {
    this.#zoom = MathUtils.clamp(this.#zoom * Math.exp(amount * 0.0011), 0.5, 2.6)
  }

  kick(force: number) {
    this.#shake = Math.min(1, this.#shake + force)
  }

  snap(car: CarState) {
    this.#yaw = Math.atan2(-car.forward.x, -car.forward.z)
    this.#orbit = 0
    this.#tilt = 0
    this.#speed = 0
    this.#place(car, 1, 0)
    this.eye.copy(this.#wish)
    this.target.copy(this.#look)
    this.#apply(0)
  }

  update(frame: Frame, car: CarState) {
    if (this.view === 'free') return
    const { dt, time } = frame
    const speed = car.velocity.length()
    this.#speed = MathUtils.damp(this.#speed, speed, 3, dt)
    const idle = time - this.#touched
    if (idle > 1.6 && speed > 3) {
      this.#orbit = MathUtils.damp(this.#orbit, 0, 1.6, dt)
      this.#tilt = MathUtils.damp(this.#tilt, 0, 1.6, dt)
    }
    const heading = car.reverse && speed > 1.5 ? 0 : 0
    const facing = Math.atan2(-car.forward.x, -car.forward.z) + heading
    const turn = MathUtils.euclideanModulo(facing - this.#yaw + Math.PI, Math.PI * 2) - Math.PI
    this.#yaw += turn * (1 - Math.exp(-dt * (2.4 + Math.min(speed, 20) * 0.12)))
    this.#place(car, dt, speed)
    const follow = 1 - Math.exp(-dt * 11)
    this.eye.lerp(this.#wish, this.view === 'hood' ? 1 : follow)
    this.target.lerp(this.#look, this.view === 'hood' ? 1 : 1 - Math.exp(-dt * 16))
    this.#shake = MathUtils.damp(this.#shake, 0, 6, dt)
    this.#apply(time)
  }

  #place(car: CarState, _dt: number, speed: number) {
    if (this.view === 'hood') {
      this.#side.copy(car.forward)
      this.#wish.copy(car.position).addScaledVector(car.forward, 0.35)
      this.#wish.y += 1.62
      this.#look.copy(this.#wish).addScaledVector(car.forward, 20)
      this.#look.y -= 1.2
      this.#camera.fov = 66
      return
    }
    const shape = VIEWS[this.view === 'close' ? 'close' : 'chase']
    const angle = this.#yaw + this.#orbit
    const distance = (shape.distance + Math.min(speed, 45) * 0.045) * this.#zoom
    const tilt = this.#tilt
    const flat = Math.cos(tilt) * distance
    this.#look.copy(car.position)
    this.#look.y += 1.28
    this.#look.addScaledVector(car.forward, Math.min(speed, 30) * 0.055 * Math.cos(this.#orbit))
    this.#wish.set(car.position.x + Math.sin(angle) * flat, car.position.y + shape.height * (0.55 + this.#zoom * 0.45) + Math.sin(tilt) * distance, car.position.z + Math.cos(angle) * flat)
    const clear = this.#blocked(this.#look, this.#wish)
    if (clear < 1) this.#wish.lerpVectors(this.#look, this.#wish, Math.max(0.18, clear - 0.04))
    const floor = Math.max(this.#ground.height(this.#wish.x, this.#wish.z), this.#ground.water(this.#wish.x, this.#wish.z)) + 0.55
    if (this.#wish.y < floor) this.#wish.y = floor
    this.#camera.fov = shape.fov + Math.min(speed, 45) * 0.36 + (car.boost ? 5 : 0)
  }

  #apply(time: number) {
    const camera = this.#camera
    camera.position.copy(this.eye)
    if (this.#shake > 0.002 && !this.still) {
      const s = this.#shake * 0.16
      camera.position.x += Math.sin(time * 61) * s
      camera.position.y += Math.sin(time * 73 + 1) * s
    }
    camera.lookAt(this.target)
    camera.updateProjectionMatrix()
  }
}
