import { Matrix4, Vector3 } from 'three/webgpu'
import type { Beat } from './beat.ts'
import { CORNERS, boneOf } from './bones.ts'
import { seat } from './fit.ts'
import { aim, type Rig } from './rig.ts'
import { Spring, clamp, mix, smooth, turnOf } from './springs.ts'

const WHEELS = CORNERS.map((corner) => boneOf(`wheel_${corner}`))
const COILS = CORNERS.map((corner) => boneOf(`coil_${corner}`))
const AXLES = [boneOf('axle_f'), boneOf('axle_r')]
const MOUNT = { x: 0.56, y: 1.11, z: 1.3 }
const FOOT = { x: 0.49, y: 0.05 }
const COIL = 0.52
const FASTEST = 0.42 * 60
const EAGER = 1.22
const SIDE = new Vector3(1, 0, 0)
const TUCK = { x: 0.6, y: 0.36, late: 0.18 }

export class Running {
  readonly hubs = CORNERS.map(() => new Vector3())
  readonly flat = [0, 0, 0, 0]
  whirl = 0
  grip = 0
  fold = 0
  #soft = CORNERS.map(() => new Spring(6.8, 0.2))
  #down = [true, true, true, true]
  #seen = [0, 0, 0, 0]
  #shown = [0, 0, 0, 0]
  #ready = false
  #seated = { y: 0, press: 0 }
  #matrix = new Matrix4()
  #part = new Matrix4()
  #from = new Vector3()
  #to = new Vector3()

  land(force: number) {
    for (const spring of this.#soft) spring.speed += force
  }

  step(rig: Rig, now: Beat) {
    const { car, fit, turned, dt } = now
    const { wheels } = car
    let fast = 0
    this.grip = 0
    for (let i = 0; i < 4; i++) {
      const wheel = wheels[i]
      const hub = this.hubs[i].copy(wheel.center).sub(car.position).applyQuaternion(turned)
      const { y, press } = seat(hub.y + fit.lift, fit, this.#seated)
      const soft = this.#soft[i]
      const touch = wheel.contact
      if (touch !== this.#down[i]) {
        this.#down[i] = touch
        soft.speed += touch ? clamp(-car.velocity.y * 0.5, 0.4, 5.2) * now.calm : -1.2
      }
      soft.speed += clamp(now.push.y, -2, 4) * 0.35
      soft.step(touch ? 0.018 + wheel.compression * 0.05 : -0.045, dt)
      const flat = (this.flat[i] = clamp(soft.hold(-0.09, 0.26) + press, -0.09, 0.34))
      hub.y = y - flat * fit.radius
      const turn = turnOf(wheel.spin - this.#seen[i]) * fit.gear
      this.#seen[i] = wheel.spin
      if (this.#ready) this.#shown[i] = (this.#shown[i] + clamp(turn, -FASTEST * dt, FASTEST * dt)) % (Math.PI * 2)
      if (dt > 0) fast = Math.max(fast, Math.abs(turn) / dt)
      if (touch) this.grip += 0.25
    }
    this.#ready = true
    this.whirl += (clamp((fast - 14) / 26, 0, 1) - this.whirl) * (1 - Math.exp(-dt * 9))
    for (let axle = 0; axle < 2; axle++) this.#pair(rig, now, axle)
  }

  #pair(rig: Rig, now: Beat, axle: number) {
    const { fit, body, car } = now
    const left = this.hubs[axle * 2]
    const right = this.hubs[axle * 2 + 1]
    const matrix = this.#matrix
    const tilt = Math.atan2(right.y - left.y, right.x - left.x)
    for (let k = 0; k < 2; k++) {
      const i = axle * 2 + k
      const flat = this.flat[i]
      const steer = car.wheels[i].steer * EAGER
      matrix.makeRotationY(steer)
      matrix.multiply(this.#part.makeRotationZ(tilt * Math.cos(steer)))
      const tucked = smooth(this.fold, axle * TUCK.late, 1 - TUCK.late + axle * TUCK.late)
      if (tucked > 0) {
        const hub = this.#to.set((k ? 1 : -1) * TUCK.x, TUCK.y, this.hubs[i].z).applyMatrix4(body)
        this.hubs[i].lerp(hub, tucked)
        this.hubs[i].y -= Math.sin(tucked * Math.PI) * 0.12
        matrix.premultiply(this.#part.makeRotationZ((k ? 1 : -1) * tucked * Math.PI * 0.5))
      }
      matrix.multiply(this.#part.makeScale(fit.size * (1 + flat * 0.62), fit.size * (1 - flat), fit.size * (1 + flat * 0.42)))
      matrix.multiply(this.#part.makeRotationX(-this.#shown[i]))
      matrix.setPosition(this.hubs[i])
      rig.put(WHEELS[i], matrix)
    }
    const middle = this.#from.addVectors(left, right).multiplyScalar(0.5)
    const span = mix(left.distanceTo(right) / 1.64, 0.6, this.fold)
    matrix.makeRotationZ(tilt).multiply(this.#part.makeScale(span, 1, 1)).setPosition(middle)
    rig.put(AXLES[axle], matrix)
    for (let k = 0; k < 2; k++) {
      const side = k ? 1 : -1
      const from = this.#from.set(side * FOOT.x, FOOT.y, 0).applyMatrix4(matrix)
      const to = this.#to.set(side * MOUNT.x, MOUNT.y, (axle ? 1 : -1) * MOUNT.z).applyMatrix4(body)
      const long = Math.max(0.12, to.sub(from).length())
      from.addScaledVector(to, 0.5)
      rig.put(COILS[axle * 2 + k], aim(this.#part, from, to, SIDE, long / COIL, clamp(Math.sqrt(COIL / long), 0.96, 1.1)))
    }
  }

  reset() {
    this.#ready = false
    for (const spring of this.#soft) spring.reset()
  }
}
