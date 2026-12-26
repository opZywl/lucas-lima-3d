import type { RigidBody } from '@dimforge/rapier3d-compat'
import { MASS, SWING } from './car.ts'
import { quat, vec, type Vec } from './math.ts'

export class BodyState {
  position = vec()
  rotation = quat()
  velocity = vec()
  spin = vec()
  centre = vec()
  right = vec(1, 0, 0)
  up = vec(0, 1, 0)
  back = vec(0, 0, 1)
  #force = vec()
  #torque = vec()

  read(body: RigidBody) {
    body.translation(this.position)
    body.rotation(this.rotation)
    body.linvel(this.velocity)
    body.angvel(this.spin)
    body.worldCom(this.centre)
    const { x, y, z, w } = this.rotation
    this.right.x = 1 - 2 * (y * y + z * z)
    this.right.y = 2 * (x * y + z * w)
    this.right.z = 2 * (x * z - y * w)
    this.up.x = 2 * (x * y - z * w)
    this.up.y = 1 - 2 * (x * x + z * z)
    this.up.z = 2 * (y * z + x * w)
    this.back.x = 2 * (x * z + y * w)
    this.back.y = 2 * (y * z - x * w)
    this.back.z = 1 - 2 * (x * x + y * y)
    this.#force.x = this.#force.y = this.#force.z = 0
    this.#torque.x = this.#torque.y = this.#torque.z = 0
  }

  toWorld(x: number, y: number, z: number, out: Vec) {
    out.x = this.position.x + this.right.x * x + this.up.x * y + this.back.x * z
    out.y = this.position.y + this.right.y * x + this.up.y * y + this.back.y * z
    out.z = this.position.z + this.right.z * x + this.up.z * y + this.back.z * z
    return out
  }

  velocityAt(point: Vec, out: Vec) {
    const x = point.x - this.centre.x
    const y = point.y - this.centre.y
    const z = point.z - this.centre.z
    out.x = this.velocity.x + this.spin.y * z - this.spin.z * y
    out.y = this.velocity.y + this.spin.z * x - this.spin.x * z
    out.z = this.velocity.z + this.spin.x * y - this.spin.y * x
    return out
  }

  hit(x: number, y: number, z: number, rx: number, ry: number, rz: number) {
    this.velocity.x += x / MASS
    this.velocity.y += y / MASS
    this.velocity.z += z / MASS
    this.spin.x += (ry * z - rz * y) / SWING
    this.spin.y += (rz * x - rx * z) / SWING
    this.spin.z += (rx * y - ry * x) / SWING
  }

  push(x: number, y: number, z: number) {
    this.#force.x += x
    this.#force.y += y
    this.#force.z += z
  }

  pushAt(x: number, y: number, z: number, point: Vec) {
    const rx = point.x - this.centre.x
    const ry = point.y - this.centre.y
    const rz = point.z - this.centre.z
    this.push(x, y, z)
    this.twist(ry * z - rz * y, rz * x - rx * z, rx * y - ry * x)
  }

  twist(x: number, y: number, z: number) {
    this.#torque.x += x
    this.#torque.y += y
    this.#torque.z += z
  }

  apply(body: RigidBody, dt: number) {
    const force = this.#force
    const torque = this.#torque
    force.x *= dt
    force.y *= dt
    force.z *= dt
    torque.x *= dt
    torque.y *= dt
    torque.z *= dt
    body.applyImpulse(force, true)
    body.applyTorqueImpulse(torque, true)
  }
}
