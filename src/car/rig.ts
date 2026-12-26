import { Bone, Euler, Matrix4, Skeleton, Vector3 } from 'three/webgpu'
import { BONES } from './bones.ts'

export type Spot = readonly [number, number, number]

const euler = new Euler()
const REST = new Matrix4()

export class Rig extends Skeleton {
  readonly next: Float32Array

  constructor() {
    super(BONES.map(() => new Bone()))
    this.computeBoneTexture()
    this.next = new Float32Array(this.boneMatrices!)
    for (let i = 0; i < BONES.length; i++) this.put(i, REST)
    this.update()
  }

  put(bone: number, matrix: Matrix4) {
    matrix.toArray(this.next, bone * 16)
  }

  hide(bone: number) {
    this.next.fill(0, bone * 16, bone * 16 + 15)
    this.next[bone * 16 + 15] = 1
  }

  read(bone: number, out: Matrix4) {
    return out.fromArray(this.next, bone * 16)
  }

  override update() {
    this.boneMatrices!.set(this.next)
    if (this.boneTexture) this.boneTexture.needsUpdate = true
  }
}

export const hinge = (out: Matrix4, base: Matrix4, [x, y, z]: Spot, rx: number, ry: number, rz: number, wide = 1, tall = wide, deep = wide) => {
  const e = out.makeRotationFromEuler(euler.set(rx, ry, rz)).elements
  for (let i = 0; i < 3; i++) {
    e[i] *= wide
    e[4 + i] *= tall
    e[8 + i] *= deep
  }
  e[12] = x - (e[0] * x + e[4] * y + e[8] * z)
  e[13] = y - (e[1] * x + e[5] * y + e[9] * z)
  e[14] = z - (e[2] * x + e[6] * y + e[10] * z)
  return out.premultiply(base)
}

const across = new Vector3()
const over = new Vector3()
const along = new Vector3()

export const aim = (out: Matrix4, from: Vector3, way: Vector3, side: Vector3, long = 1, thick = 1) => {
  along.copy(way).normalize()
  across.copy(side).addScaledVector(along, -side.dot(along)).normalize()
  over.crossVectors(across, along)
  return out.makeBasis(across.multiplyScalar(thick), along.multiplyScalar(long), over.multiplyScalar(thick)).setPosition(from)
}
