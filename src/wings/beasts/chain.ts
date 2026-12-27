import { rotate } from '../math.ts'

export class Chain {
  readonly q: Float32Array
  readonly p: Float32Array
  #from: Float32Array
  #own = new Float32Array(4)

  constructor(joints: readonly (readonly number[])[]) {
    this.q = new Float32Array(joints.length * 4)
    this.p = new Float32Array(joints.length * 3)
    this.#from = new Float32Array(joints.length * 3)
    joints.forEach((joint, i) => {
      for (let k = 0; k < 3; k++) this.#from[i * 3 + k] = joint[k] - (i ? joints[i - 1][k] : 0)
    })
  }

  start(x: number, y: number, z: number, yaw: number) {
    const { q, p } = this
    q[0] = q[2] = 0
    q[1] = Math.sin(yaw / 2)
    q[3] = Math.cos(yaw / 2)
    rotate(q, 0, this.#from[0], this.#from[1], this.#from[2], p, 0)
    p[0] += x
    p[1] += y
    p[2] += z
  }

  link(i: number, yaw: number, pitch: number, roll = 0) {
    const { q, p } = this
    const own = this.#own
    const cy = Math.cos(yaw / 2)
    const sy = Math.sin(yaw / 2)
    const cp = Math.cos(pitch / 2)
    const sp = Math.sin(pitch / 2)
    const cr = Math.cos(roll / 2)
    const sr = Math.sin(roll / 2)
    const x = cy * sp
    const y = sy * cp
    const z = -sy * sp
    const w = cy * cp
    own[0] = x * cr + y * sr
    own[1] = y * cr - x * sr
    own[2] = z * cr + w * sr
    own[3] = w * cr - z * sr
    const a = i * 4
    const b = a - 4
    if (i) {
      rotate(q, b, this.#from[i * 3], this.#from[i * 3 + 1], this.#from[i * 3 + 2], p, i * 3)
      for (let k = 0; k < 3; k++) p[i * 3 + k] += p[i * 3 - 3 + k]
    }
    const from = i ? b : a
    const ax = q[from]
    const ay = q[from + 1]
    const az = q[from + 2]
    const aw = q[from + 3]
    const [bx, by, bz, bw] = own
    q[a] = aw * bx + ax * bw + ay * bz - az * by
    q[a + 1] = aw * by - ax * bz + ay * bw + az * bx
    q[a + 2] = aw * bz + ax * by - ay * bx + az * bw
    q[a + 3] = aw * bw - ax * bx - ay * by - az * bz
  }

  point(i: number, x: number, y: number, z: number, out: number[] | Float32Array) {
    rotate(this.q, i * 4, x, y, z, out, 0)
    for (let k = 0; k < 3; k++) out[k] += this.p[i * 3 + k]
  }
}
