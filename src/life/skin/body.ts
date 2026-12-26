import { Euler, Matrix4, Quaternion, Vector3 } from 'three/webgpu'
import { Clip, type ClipSpec } from './clip.ts'
import type { Rig } from './rig.ts'

const hinge = new Vector3()
const euler = new Euler()
const basis = new Matrix4()

export interface Leg {
  bones: [number, number, number]
  parent: number
  rest: Vector3
  foot: Vector3
  lengths: [number, number]
  bend: Vector3
  side: number
  hind: boolean
}

const frameOf = (along: Vector3, normal: Vector3) => {
  const z = along.clone().normalize()
  const x = normal.clone().addScaledVector(z, -normal.dot(z)).normalize()
  return new Quaternion().setFromRotationMatrix(basis.makeBasis(x, new Vector3().crossVectors(z, x), z))
}

export class Body {
  readonly rig: Rig
  readonly root = new Vector3()
  neck = 0
  readonly q: Quaternion[]
  readonly wq: Quaternion[]
  readonly wp: Vector3[]
  readonly joints: Vector3[]
  readonly legs: Leg[] = []
  sliced = false
  #next: (() => void) | null = null

  constructor(rig: Rig) {
    this.rig = rig
    this.q = rig.names.map(() => new Quaternion())
    this.wq = rig.names.map(() => new Quaternion())
    this.wp = rig.names.map(() => new Vector3())
    this.joints = rig.names.map((name) => new Vector3(...rig.joint(name)))
    for (const [hind, ...names] of [[false, 'arm', 'fore', 'hand'], [true, 'thigh', 'shin', 'foot']] as const) {
      for (const [side, tag] of [[1, 'R'], [-1, 'L']] as const) {
        const [a, b, c] = names.map((name) => rig.index(name + tag))
        if (a < 0 || c < 0) continue
        const [ja, jb, jc] = [a, b, c].map((i) => this.joints[i])
        const rest = new Vector3(...rig.tips[names[2] + tag])
        const line = jc.clone().sub(ja).normalize()
        const bend = jb.clone().sub(ja)
        bend.addScaledVector(line, -bend.dot(line)).normalize()
        this.legs.push({ bones: [a, b, c], parent: rig.parents[a], rest, foot: rest.clone().sub(jc), lengths: [ja.distanceTo(jb), jb.distanceTo(jc)], bend, side, hind })
      }
    }
  }

  reset() {
    this.root.set(0, 0, 0)
    this.neck = 0
    for (const q of this.q) q.identity()
    return this
  }

  turn(name: string, x: number, y = 0, z = 0) {
    const i = this.rig.index(name)
    if (i >= 0) this.q[i].setFromEuler(euler.set(x, y, z, 'YXZ'))
    return this
  }

  add(name: string, x: number, y = 0, z = 0) {
    const i = this.rig.index(name)
    if (i >= 0) this.q[i].premultiply(new Quaternion().setFromEuler(euler.set(x, y, z, 'YXZ')))
    return this
  }

  lids(shut: number) {
    for (const lid of this.rig.lids) this.q[lid.bone].setFromAxisAngle(hinge.set(...lid.axis), lid.close * shut)
    return this
  }

  solve() {
    const { parents } = this.rig
    const head = this.rig.index('head')
    for (let i = 0; i < parents.length; i++) {
      const p = parents[i]
      if (p < 0) {
        this.wq[i].copy(this.q[i])
        this.wp[i].copy(this.joints[i]).add(this.root)
      } else {
        this.wq[i].multiplyQuaternions(this.wq[p], this.q[i])
        this.wp[i].copy(this.joints[i]).sub(this.joints[p]).multiplyScalar(i === head ? 1 + this.neck : 1).applyQuaternion(this.wq[p]).add(this.wp[p])
      }
    }
    return this
  }

  reach(leg: Leg, target: Vector3, pitch: number, splay = 0, yaw = 0) {
    const [a, b, c] = leg.bones
    const parent = this.wq[leg.parent]
    const from = this.joints[a].clone().sub(this.joints[leg.parent]).applyQuaternion(parent).add(this.wp[leg.parent])
    const footTurn = new Quaternion().setFromEuler(euler.set(pitch, yaw * leg.side, 0, 'YXZ'))
    const ankle = target.clone().sub(leg.foot.clone().applyQuaternion(footTurn))
    const line = ankle.clone().sub(from)
    const [l1, l2] = leg.lengths
    const far = (l1 + l2) * 0.9985
    let distance = line.length()
    if (distance > far) {
      ankle.copy(from).addScaledVector(line, far / distance)
      line.copy(ankle).sub(from)
      distance = far
    }
    distance = Math.max(distance, Math.abs(l1 - l2) * 1.02 + 1e-4)
    line.normalize()
    const hint = leg.bend.clone().applyQuaternion(parent)
    hint.x += splay * leg.side
    hint.addScaledVector(line, -hint.dot(line)).normalize()
    const along = (l1 * l1 + distance * distance - l2 * l2) / (2 * distance)
    const up = Math.sqrt(Math.max(0, l1 * l1 - along * along))
    const knee = from.clone().addScaledVector(line, along).addScaledVector(hint, up)
    const restUpper = this.joints[b].clone().sub(this.joints[a])
    const restLower = this.joints[c].clone().sub(this.joints[b])
    const restLine = this.joints[c].clone().sub(this.joints[a]).normalize()
    const restNormal = new Vector3().crossVectors(restLine, leg.bend).normalize()
    const normal = new Vector3().crossVectors(line, hint).normalize()
    const upper = frameOf(knee.clone().sub(from), normal).multiply(frameOf(restUpper, restNormal).invert())
    const lower = frameOf(ankle.clone().sub(knee), normal).multiply(frameOf(restLower, restNormal).invert())
    this.wq[a].copy(upper)
    this.wq[b].copy(lower)
    this.wq[c].copy(footTurn)
    this.q[a].copy(parent).invert().multiply(upper)
    this.q[b].copy(upper).invert().multiply(lower)
    this.q[c].copy(lower).invert().multiply(footTurn)
    this.wp[a].copy(from)
    this.wp[b].copy(knee)
    this.wp[c].copy(ankle)
    return this
  }

  tip(leg: Leg, out = new Vector3()) {
    const c = leg.bones[2]
    return out.copy(leg.foot).applyQuaternion(this.wq[c]).add(this.wp[c])
  }

  write(clip: Clip, frame: number) {
    let at = frame * clip.stride
    clip.data[at++] = this.root.x
    clip.data[at++] = this.root.y
    clip.data[at++] = this.root.z
    clip.data[at++] = this.neck
    for (const q of this.q) {
      clip.data[at++] = q.x
      clip.data[at++] = q.y
      clip.data[at++] = q.z
      clip.data[at++] = q.w
    }
  }

  record(spec: ClipSpec, pose: (phase: number, body: Body, frame: number) => void) {
    const clip = new Clip(spec, this.rig.count)
    const last = spec.loop ? spec.frames : spec.frames - 1
    let f = 0
    this.#next = () => {
      this.reset()
      pose(f / last, this, f)
      this.write(clip, f)
      if (++f < spec.frames) return
      clip.settle()
      this.#next = null
    }
    if (!this.sliced) this.work(Infinity)
    return clip
  }

  work(until: number) {
    while (this.#next && performance.now() < until) this.#next()
    return this.#next === null
  }
}
