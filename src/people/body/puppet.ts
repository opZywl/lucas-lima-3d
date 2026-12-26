import { ANKLE, BONE, BONES, CHEST_Y, FOREARM, HEAD_Y, HIPS_Y, HIP_DROP, HIP_WIDE, REST, SHIN, THIGH, UPPER_ARM } from './bones.ts'
import { ARM_L, ARM_R, BEND, BP, BR, BW, FLIP, FP, FW, FX, FY, FZ, GH, GRIP, GX, GY, GZ, HP, HR, HW, HX, HY, HZ, KNEE, LEG_L, LEG_R, LIFT, LOOSE, NP, NR, NW, ROLL, SPREAD, SQ, SWING, TURN, TWIST, WRIST, type Pose } from './pose.ts'
import type { Shape } from './shape.ts'
import { bow, copy, flipSide, lean, mat, mul, type Mat } from './turn.ts'
import { REAL } from '../real.ts'

const LINE = [0.5, 0.09, 0.075, 0.55, 0.155, 0.126, 0.65, 0.182, 0.151, 0.8, 0.18, 0.151, 0.95, 0.163, 0.133, 1.05, 0.13, 0.11, 1.15, 0.078, 0.076]
const REACH = 0.9985
const NECK = 0.018

export interface Grip {
  hand: 'R' | 'L' | 'both' | 'chest' | 'free'
  at: [number, number, number]
  turn: [number, number, number]
  follow: number
  size: number
}

const local = mat()
const other = mat()
const fine = mat()
const root = mat()
const blank = mat()
const by = new Float64Array(3)
const bone = new Float64Array(6)
const aim = new Float64Array(6)

export interface Spot3 {
  x: number
  y: number
  z: number
}

export class Puppet {
  readonly turns: Mat[] = Array.from({ length: BONES }, mat)
  readonly at = new Float64Array(BONES * 3)
  readonly size = new Float64Array(BONES * 3).fill(1)
  readonly free = new Float64Array(6)
  shape: Shape
  stand = REAL
  tall = REAL
  halo = REAL
  spin = REAL
  tuftX = REAL
  tuftZ = REAL
  grip: Grip | null = null
  gripSize = REAL
  drop = REAL
  weight = REAL
  grow = REAL
  tiltX = REAL
  tiltZ = REAL
  readonly #frame = new Float64Array([1, 0, 1, 1, 0])
  #side = new Float64Array(3)
  #depth = REAL

  constructor(shape: Shape) {
    this.shape = shape
    this.grow = 1
    this.dress(shape)
  }

  dress(shape: Shape) {
    this.shape = shape
    this.tall = shape.tall
    this.stand = ANKLE * shape.foot + (THIGH + SHIN) * shape.stride * 0.985 + HIP_DROP * shape.torso
    this.#depth = 0.15 * (Math.max(shape.belly[1], shape.chest[1]) - 1)
    const set = (bone: number, x: number, y: number, z: number) => {
      this.size[bone * 3] = x
      this.size[bone * 3 + 1] = y
      this.size[bone * 3 + 2] = z
    }
    const { hips, belly, chest, head, arm, reach, hand, leg, stride, foot, torso } = shape
    set(BONE.hips, hips[0], torso, hips[1])
    set(BONE.spine, belly[0], torso, belly[1])
    set(BONE.chest, chest[0], torso, chest[1])
    set(BONE.head, ...head)
    set(BONE.tuft, ...head)
    for (const at of [BONE.armR, BONE.armL]) {
      set(at, reach, arm, arm)
      set(at + 1, reach, arm, arm)
      set(at + 2, reach, arm, arm)
      set(at + 3, hand, hand, hand)
    }
    for (const at of [BONE.legR, BONE.legL]) {
      set(at, leg, stride, leg)
      set(at + 1, leg, stride, leg)
      set(at + 2, leg, stride, leg)
      set(at + 3, foot, foot, foot)
    }
  }

  #spot(from: number, out: Float64Array) {
    const m = this.turns[from]
    const a = from * 3
    const x = by[0]
    const y = by[1]
    const z = by[2]
    out[0] = this.at[a] + m[0] * x + m[1] * y + m[2] * z
    out[1] = this.at[a + 1] + m[3] * x + m[4] * y + m[5] * z
    out[2] = this.at[a + 2] + m[6] * x + m[7] * y + m[8] * z
  }

  #hang(child: number, parent: number) {
    const m = this.turns[parent]
    const { at } = this
    const x = by[0]
    const y = by[1]
    const z = by[2]
    at[child * 3] = at[parent * 3] + m[0] * x + m[1] * y + m[2] * z
    at[child * 3 + 1] = at[parent * 3 + 1] + m[3] * x + m[4] * y + m[5] * z
    at[child * 3 + 2] = at[parent * 3 + 2] + m[6] * x + m[7] * y + m[8] * z
  }

  #limb(first: number, arm: boolean, mirrored: boolean) {
    const { at, turns, size } = this
    const s = first * 3
    const give = arm ? 1.14 : 1.3
    let a = bone[0]
    let b = bone[1]
    let ex = aim[3]
    let ey = aim[4]
    let ez = aim[5]
    let dx = aim[0] - at[s]
    const dy = aim[1] - at[s + 1]
    const dz = aim[2] - at[s + 2]
    if (mirrored) {
      dx = -dx
      ex = -ex
    }
    const far = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6
    const stretch = Math.min(give, Math.max(1, far / ((a + b) * REACH)))
    a *= stretch
    b *= stretch
    const reach = Math.min(Math.max(far, Math.abs(a - b) + 0.02), (a + b) * REACH)
    const ux = dx / far
    const uy = dy / far
    const uz = dz / far
    const side = ex * ux + ey * uy + ez * uz
    ex -= ux * side
    ey -= uy * side
    ez -= uz * side
    const n = 1 / (Math.sqrt(ex * ex + ey * ey + ez * ez) || 1)
    ex *= n
    ey *= n
    ez *= n
    const cosA = (a * a + reach * reach - b * b) / (2 * a * reach)
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA))
    const along = a * cosA
    const cosB = (reach - along) / b
    const sinB = (a * sinA) / b
    const upper = turns[first]
    const lower = turns[first + 2]
    const px = ux * cosA + ex * sinA
    const py = uy * cosA + ey * sinA
    const pz = uz * cosA + ez * sinA
    const qx = ux * cosB - ex * sinB
    const qy = uy * cosB - ey * sinB
    const qz = uz * cosB - ez * sinB
    let hx = ey * uz - ez * uy
    let hy = ez * ux - ex * uz
    let hz = ex * uy - ey * ux
    if (!arm) {
      hx = -hx
      hy = -hy
      hz = -hz
    }
    for (let i = 0; i < 2; i++) {
      const out = i ? lower : upper
      const vx = i ? qx : px
      const vy = i ? qy : py
      const vz = i ? qz : pz
      const long = arm ? 0 : 1
      const wide = arm ? 1 : 0
      const sign = arm ? 1 : -1
      out[long] = sign * vx
      out[long + 3] = sign * vy
      out[long + 6] = sign * vz
      out[wide] = hx
      out[wide + 3] = hy
      out[wide + 6] = hz
      out[2] = arm ? vy * hz - vz * hy : -(hy * vz - hz * vy)
      out[5] = arm ? vz * hx - vx * hz : -(hz * vx - hx * vz)
      out[8] = arm ? vx * hy - vy * hx : -(hx * vy - hy * vx)
    }
    if (mirrored) {
      flipSide(upper)
      flipSide(lower)
    }
    const flip = mirrored ? -1 : 1
    for (let i = 1; i < 3; i++) {
      const o = (first + i) * 3
      at[o] = at[s] + px * a * flip
      at[o + 1] = at[s + 1] + py * a
      at[o + 2] = at[s + 2] + pz * a
    }
    const end = first + 3
    at[end * 3] = at[(end - 1) * 3] + qx * b * flip
    at[end * 3 + 1] = at[(end - 1) * 3 + 1] + qy * b
    at[end * 3 + 2] = at[(end - 1) * 3 + 2] + qz * b
    lean(turns[first + 1], upper, lower, 0.5)
    const axis = arm ? 0 : 1
    const long = (arm ? this.shape.reach : this.shape.stride) * stretch
    for (let i = 0; i < 3; i++) size[(first + i) * 3 + axis] = long
  }

  #arm(pose: Pose, base: number, first: number, mirrored: boolean) {
    const { turns, shape, at } = this
    const a = UPPER_ARM * shape.reach
    const b = FOREARM * shape.reach
    const sign = mirrored ? -1 : 1
    const chest = turns[BONE.chest]
    bone[0] = a
    bone[1] = b
    by[0] = sign * 0.158 * (0.35 + 0.65 * shape.chest[0]) * (0.85 + 0.15 * shape.arm)
    by[1] = 0.155 * shape.torso
    by[2] = 0
    this.#hang(first, BONE.chest)
    for (let i = 0; i < 3; i++) this.size[(first + i) * 3] = shape.reach
    const swing = pose[base + SWING]
    const angle = pose[base + SPREAD] - Math.PI / 2
    const twist = pose[base + TWIST]
    const cx = Math.cos(swing)
    const sx = Math.sin(swing)
    const cz = Math.cos(angle)
    const sz = Math.sin(angle)
    const ct = Math.cos(twist)
    const st = Math.sin(twist)
    local[0] = cz
    local[1] = -sz * ct
    local[2] = sz * st
    local[3] = cx * sz
    local[4] = cx * cz * ct - sx * st
    local[5] = -cx * cz * st - sx * ct
    local[6] = sx * sz
    local[7] = sx * cz * ct + cx * st
    local[8] = -sx * cz * st + cx * ct
    if (mirrored) flipSide(local)
    mul(turns[first], chest, local)
    const c = Math.cos(pose[base + BEND])
    const s = Math.sin(pose[base + BEND]) * sign
    fine[0] = c
    fine[1] = 0
    fine[2] = s
    fine[3] = 0
    fine[4] = 1
    fine[5] = 0
    fine[6] = -s
    fine[7] = 0
    fine[8] = c
    mul(turns[first + 2], turns[first], fine)
    by[0] = sign * a
    by[1] = 0
    this.#hang(first + 1, first)
    this.#hang(first + 2, first)
    by[0] = sign * b
    this.#hang(first + 3, first + 2)
    lean(turns[first + 1], turns[first], turns[first + 2], 0.5)
    const grip = Math.min(1, Math.max(0, pose[base + GRIP]))
    const e = (first + 3) * 3
    if (grip > 0.002) {
      const k = Math.min(1, Math.max(0, pose[base + GH]))
      const goal = this.#side
      const x = sign * pose[base + GX]
      const y = pose[base + GY]
      const z = -pose[base + GZ]
      let gx = 0
      let gy = 0
      let gz = 0
      if (k < 1) {
        by[0] = x * (1 + 0.6 * (Math.max(shape.chest[0], shape.belly[0]) - 1))
        by[1] = y * shape.torso
        by[2] = z - this.#depth * Math.sign(-z || 1)
        this.#spot(BONE.chest, goal)
        gx += goal[0] * (1 - k)
        gy += goal[1] * (1 - k)
        gz += goal[2] * (1 - k)
      }
      if (k > 0) {
        const { head } = shape
        by[0] = x * head[0]
        by[1] = y * head[1]
        by[2] = z * head[2]
        this.#spot(BONE.head, goal)
        gx += goal[0] * k
        gy += goal[1] * k
        gz += goal[2] * k
      }
      const out = 0.55 + twist
      const px = sign * out
      const w = grip * grip * (3 - 2 * grip)
      const o = first * 3
      const m = (first + 1) * 3
      aim[0] = at[e] + (gx - at[e]) * grip
      aim[1] = at[e + 1] + (gy - at[e + 1]) * grip
      aim[2] = at[e + 2] + (gz - at[e + 2]) * grip
      aim[3] = ((at[m] - at[o]) / a) * (1 - w) * 0.8 + (chest[0] * px - chest[1] * 0.8 + chest[2] * 0.3) * w
      aim[4] = ((at[m + 1] - at[o + 1]) / a) * (1 - w) * 0.8 + (chest[3] * px - chest[4] * 0.8 + chest[5] * 0.3) * w
      aim[5] = ((at[m + 2] - at[o + 2]) / a) * (1 - w) * 0.8 + (chest[6] * px - chest[7] * 0.8 + chest[8] * 0.3) * w
      this.#limb(first, true, mirrored)
    }
    this.#clear(first, mirrored)
    const ch = Math.cos(pose[base + TURN])
    const sh = Math.sin(pose[base + TURN])
    const cw = Math.cos(-pose[base + WRIST])
    const sw = Math.sin(-pose[base + WRIST])
    local[0] = cw
    local[1] = -sw
    local[2] = 0
    local[3] = ch * sw
    local[4] = ch * cw
    local[5] = -sh
    local[6] = sh * sw
    local[7] = sh * cw
    local[8] = ch
    if (mirrored) flipSide(local)
    mul(turns[first + 3], turns[first + 2], local)
  }

  #clear(first: number, mirrored: boolean) {
    const { at, turns, shape } = this
    const a = bone[0]
    const e = (first + 3) * 3
    const chest = turns[BONE.chest]
    const c = BONE.chest * 3
    const fore = turns[first + 2]
    const sign = mirrored ? -1 : 1
    const palm = 0.05 * shape.hand * sign
    const wx = at[e] + fore[0] * palm - at[c]
    const wy = at[e + 1] + fore[3] * palm - at[c + 1]
    const wz = at[e + 2] + fore[6] * palm - at[c + 2]
    const lx = chest[0] * wx + chest[3] * wy + chest[6] * wz
    const ly = chest[1] * wx + chest[4] * wy + chest[7] * wz
    const lz = chest[2] * wx + chest[5] * wy + chest[8] * wz
    const y = ly / shape.torso + CHEST_Y
    if (y < 0.44 || y > 1.17) return
    let i = 0
    while (i < LINE.length - 6 && LINE[i + 3] < y) i += 3
    const t = Math.min(1, Math.max(0, (y - LINE[i]) / (LINE[i + 3] - LINE[i])))
    const low = y < 0.76 ? shape.hips : shape.belly
    const high = y < 0.76 ? shape.belly : shape.chest
    const k = y < 0.76 ? Math.min(1, Math.max(0, (y - 0.6) / 0.16)) : Math.min(1, (y - 0.76) / 0.18)
    const margin = 0.05 * shape.hand
    const rx = (LINE[i + 1] + (LINE[i + 4] - LINE[i + 1]) * t) * (low[0] + (high[0] - low[0]) * k) + margin
    const rz = (LINE[i + 2] + (LINE[i + 5] - LINE[i + 2]) * t) * (low[1] + (high[1] - low[1]) * k) + margin
    const inside = Math.sqrt((lx / rx) ** 2 + (lz / rz) ** 2)
    if (inside >= 1) return
    const grow = 1 / Math.max(inside, 0.25) - 1
    const px = lx * grow
    const pz = (inside < 0.25 ? -rz : lz) * grow
    const s = (first + 1) * 3
    const o = first * 3
    aim[0] = at[e] + chest[0] * px + chest[2] * pz
    aim[1] = at[e + 1] + chest[3] * px + chest[5] * pz
    aim[2] = at[e + 2] + chest[6] * px + chest[8] * pz
    aim[3] = (at[s] - at[o]) / a
    aim[4] = (at[s + 1] - at[o + 1]) / a
    aim[5] = (at[s + 2] - at[o + 2]) / a
    this.#limb(first, true, mirrored)
  }

  #leg(pose: Pose, base: number, first: number, mirrored: boolean, planted: Float64Array | null) {
    const { shape, turns, at } = this
    const sign = mirrored ? -1 : 1
    const hips = turns[BONE.hips]
    const { weight } = this
    by[0] = sign * HIP_WIDE * (0.4 + 0.6 * shape.hips[0])
    by[1] = -HIP_DROP * shape.torso
    by[2] = 0
    this.#hang(first, BONE.hips)
    const loose = Math.min(1, Math.max(0, pose[LOOSE]))
    const wide = sign * (HIP_WIDE * (0.4 + 0.6 * shape.hips[0]) + pose[base + FX])
    const rise = ANKLE * shape.foot
    let tx = wide
    let ty = rise + pose[base + FY]
    let tz = -pose[base + FZ]
    let pitch = pose[base + FP]
    let yaw = -sign * pose[base + FW]
    if (planted && weight > 0) {
      const o = mirrored ? 5 : 0
      tx += (planted[o] - tx) * weight
      ty += planted[o + 1] * weight
      tz += (planted[o + 2] - tz) * weight
      pitch += planted[o + 3] * weight
      yaw += (planted[o + 4] - yaw) * weight
    }
    const foot = turns[first + 3]
    const cp = Math.cos(pitch)
    const sp = Math.sin(pitch)
    const cy = Math.cos(yaw)
    const sy = Math.sin(yaw)
    foot[0] = cy
    foot[1] = sy * sp
    foot[2] = sy * cp
    foot[3] = 0
    foot[4] = cp
    foot[5] = -sp
    foot[6] = -sy
    foot[7] = cy * sp
    foot[8] = cy * cp
    const out = -yaw * 0.7 + sign * pose[base + KNEE]
    let kx = Math.sin(out)
    let ky = 0.45
    let kz = -Math.cos(out)
    if (loose > 0) {
      const h = BONE.hips * 3
      const lx = wide
      const ly = ty - this.stand
      const lz = tz
      tx += (at[h] + hips[0] * lx + hips[1] * ly + hips[2] * lz - tx) * loose
      ty += (at[h + 1] + hips[3] * lx + hips[4] * ly + hips[5] * lz - ty) * loose
      tz += (at[h + 2] + hips[6] * lx + hips[7] * ly + hips[8] * lz - tz) * loose
      copy(other, foot)
      mul(fine, hips, other)
      lean(foot, other, fine, loose)
      const x = hips[0] * kx + hips[1] * ky + hips[2] * kz
      const y = hips[3] * kx + hips[4] * ky + hips[5] * kz
      const z = hips[6] * kx + hips[7] * ky + hips[8] * kz
      kx += (x - kx) * loose
      ky += (y - ky) * loose
      kz += (z - kz) * loose
    }
    bone[0] = THIGH * shape.stride
    bone[1] = SHIN * shape.stride
    aim[0] = tx
    aim[1] = ty
    aim[2] = tz
    aim[3] = kx
    aim[4] = ky
    aim[5] = kz
    this.#limb(first, false, mirrored)
  }

  solve(pose: Pose, planted: Float64Array | null) {
    const { turns, at, shape } = this
    const { torso } = shape
    at[0] = pose[HX]
    at[1] = this.stand + pose[HY] + this.drop
    at[2] = -pose[HZ]
    by[0] = pose[HP]
    by[1] = pose[HW]
    by[2] = pose[HR]
    bow(turns[BONE.hips], by)
    by[0] = pose[BP] * 0.45 + shape.stoop * 0.4
    by[1] = pose[BW] * 0.45
    by[2] = pose[BR] * 0.45
    mul(turns[BONE.spine], turns[BONE.hips], bow(local, by))
    by[0] = pose[BP] * 0.55 + shape.stoop * 0.6
    by[1] = pose[BW] * 0.55
    by[2] = pose[BR] * 0.55
    mul(turns[BONE.chest], turns[BONE.spine], bow(local, by))
    by[0] = pose[NP] - shape.stoop * 0.8
    by[1] = pose[NW]
    by[2] = pose[NR]
    mul(turns[BONE.head], turns[BONE.chest], bow(local, by))
    by[0] = by[2] = 0
    by[1] = (0.72 - HIPS_Y) * torso
    this.#hang(BONE.spine, BONE.hips)
    by[1] = (CHEST_Y - 0.72) * torso
    this.#hang(BONE.chest, BONE.spine)
    by[1] = (HEAD_Y - CHEST_Y) * torso - NECK
    this.#hang(BONE.head, BONE.chest)
    this.#leg(pose, LEG_R, BONE.legR, false, planted)
    this.#leg(pose, LEG_L, BONE.legL, true, planted)
    this.#arm(pose, ARM_R, BONE.armR, false)
    this.#arm(pose, ARM_L, BONE.armL, true)
    this.#trim()
  }

  #trim() {
    const { turns, at, size, shape, grip } = this
    const { head } = shape
    by[0] = this.tuftX
    by[1] = 0
    by[2] = this.tuftZ
    mul(turns[BONE.tuft], turns[BONE.head], bow(local, by))
    by[0] = 0
    by[1] = (1.5 - HEAD_Y) * head[1]
    by[2] = 0.12 * head[2]
    this.#hang(BONE.tuft, BONE.head)
    const h = BONE.halo * 3
    by[1] = (1.7 - HEAD_Y) * head[1]
    by[2] = 0
    this.#hang(BONE.halo, BONE.head)
    if (this.halo > 0) {
      by[1] = this.spin
      bow(turns[BONE.halo], by)
    }
    size[h] = size[h + 1] = size[h + 2] = this.halo
    const p = BONE.prop * 3
    const scale = grip ? grip.size * this.gripSize : 0
    size[p] = size[p + 1] = size[p + 2] = scale
    if (!grip || scale <= 0) return
    const prop = turns[BONE.prop]
    bow(local, grip.turn)
    if (grip.hand === 'free') {
      const { free } = this
      at[p] = free[0]
      at[p + 1] = free[1]
      at[p + 2] = free[2]
      by[0] = free[3]
      by[1] = free[4]
      by[2] = free[5]
      bow(prop, by)
      return
    }
    if (grip.hand === 'chest') {
      for (let i = 0; i < 3; i++) at[p + i] = at[BONE.chest * 3 + i]
      mul(prop, turns[BONE.chest], local)
      this.#nudge(p, turns[BONE.chest], grip.at, 1)
      return
    }
    const right = BONE.handR
    const left = BONE.handL
    const main = grip.hand === 'L' ? left : right
    const sign = grip.hand === 'L' ? -1 : 1
    if (grip.hand === 'both') {
      for (let i = 0; i < 3; i++) at[p + i] = (at[right * 3 + i] + at[left * 3 + i]) / 2
      mul(prop, turns[BONE.chest], local)
      this.#nudge(p, turns[BONE.chest], grip.at, 1)
      return
    }
    const hand = turns[main]
    for (let i = 0; i < 3; i++) at[p + i] = at[main * 3 + i] + hand[i * 3] * sign * 0.065 * shape.hand
    mul(prop, turns[BONE.chest], local)
    if (grip.follow > 0) {
      blank[0] = 0
      blank[1] = -sign
      blank[2] = 0
      blank[3] = sign
      blank[4] = 0
      blank[5] = 0
      blank[6] = 0
      blank[7] = 0
      blank[8] = 1
      mul(fine, hand, blank)
      mul(other, fine, local)
      lean(prop, copy(fine, prop), other, grip.follow)
    }
    this.#nudge(p, prop, grip.at, sign)
  }

  #nudge(p: number, m: Mat, way: readonly number[], sign: number) {
    const { at } = this
    const x = way[0] * sign
    at[p] += m[0] * x + m[1] * way[1] + m[2] * way[2]
    at[p + 1] += m[3] * x + m[4] * way[1] + m[5] * way[2]
    at[p + 2] += m[6] * x + m[7] * way[1] + m[8] * way[2]
  }

  reach(out: Spot3, both: boolean) {
    const { at } = this
    const frame = this.#frame
    const r = BONE.handR * 3
    const l = both ? BONE.handL * 3 : r
    const x = (at[r] + at[l]) / 2
    const y = (at[r + 1] + at[l + 1]) / 2
    const z = (at[r + 2] + at[l + 2]) / 2 - 0.05
    out.x += (frame[0] * x + frame[1] * z) * frame[2]
    out.y += y * frame[3] + frame[4]
    out.z += (frame[0] * z - frame[1] * x) * frame[2]
  }

  write(pose: Pose, yaw: number, out: Float32Array, offset: number) {
    const { turns, at, size } = this
    const tall = this.tall * this.grow
    const squash = Math.min(1.45, Math.max(0.55, 1 + pose[SQ]))
    const wide = tall / Math.sqrt(squash)
    const high = tall * squash
    const pivot = this.stand + 0.12
    const flipped = Math.abs(pose[FLIP]) + Math.abs(pose[ROLL]) > 1e-4
    if (flipped) {
      by[0] = pose[FLIP]
      by[1] = 0
      by[2] = pose[ROLL]
      bow(root, by)
    }
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    const lift = pose[LIFT] * tall
    const loose = this.grip?.hand === 'free'
    const frame = this.#frame
    frame[0] = c
    frame[1] = s
    frame[2] = wide
    frame[3] = high
    frame[4] = lift
    for (let bone = 0; bone < BONES; bone++) {
      const m = turns[bone]
      const j = bone * 3
      const sx = size[j]
      const sy = size[j + 1]
      const sz = size[j + 2]
      const rx = REST[j]
      const ry = REST[j + 1]
      const rz = REST[j + 2]
      const o = offset + bone * 12
      let a0 = m[0] * sx
      let a1 = m[1] * sy
      let a2 = m[2] * sz
      let b0 = m[3] * sx
      let b1 = m[4] * sy
      let b2 = m[5] * sz
      let c0 = m[6] * sx
      let c1 = m[7] * sy
      let c2 = m[8] * sz
      if (bone === BONE.prop && loose) {
        for (let i = 0; i < 9; i++) out[o + i + Math.floor(i / 3)] = m[i] * sx
        out[o + 3] = at[j]
        out[o + 7] = at[j + 1]
        out[o + 11] = at[j + 2]
        continue
      }
      if (bone === BONE.halo) {
        let x = at[j]
        let y = at[j + 1]
        let z = at[j + 2]
        if (flipped) {
          y -= pivot
          const ax = root[0] * x + root[1] * y + root[2] * z
          const ay = root[3] * x + root[4] * y + root[5] * z
          z = root[6] * x + root[7] * y + root[8] * z
          x = ax
          y = ay + pivot
        }
        for (let i = 0; i < 9; i++) out[o + i + Math.floor(i / 3)] = m[i] * sx * tall
        out[o + 3] = (c * x + s * z) * wide
        out[o + 7] = y * high + lift + 0.13 * tall
        out[o + 11] = (c * z - s * x) * wide
        continue
      }
      let px = at[j] - a0 * rx - a1 * ry - a2 * rz
      let py = at[j + 1] - b0 * rx - b1 * ry - b2 * rz
      let pz = at[j + 2] - c0 * rx - c1 * ry - c2 * rz
      if (flipped) {
        const g = root
        py -= pivot
        const x = g[0] * px + g[1] * py + g[2] * pz
        const y = g[3] * px + g[4] * py + g[5] * pz
        const z = g[6] * px + g[7] * py + g[8] * pz
        px = x
        py = y + pivot
        pz = z
        const a = g[0] * a0 + g[1] * b0 + g[2] * c0
        const b = g[3] * a0 + g[4] * b0 + g[5] * c0
        const d = g[6] * a0 + g[7] * b0 + g[8] * c0
        a0 = a
        b0 = b
        c0 = d
        const e = g[0] * a1 + g[1] * b1 + g[2] * c1
        const f = g[3] * a1 + g[4] * b1 + g[5] * c1
        const h = g[6] * a1 + g[7] * b1 + g[8] * c1
        a1 = e
        b1 = f
        c1 = h
        const k = g[0] * a2 + g[1] * b2 + g[2] * c2
        const l = g[3] * a2 + g[4] * b2 + g[5] * c2
        const n = g[6] * a2 + g[7] * b2 + g[8] * c2
        a2 = k
        b2 = l
        c2 = n
      }
      out[o] = (c * a0 + s * c0) * wide
      out[o + 1] = (c * a1 + s * c1) * wide
      out[o + 2] = (c * a2 + s * c2) * wide
      out[o + 3] = (c * px + s * pz) * wide
      out[o + 4] = b0 * high
      out[o + 5] = b1 * high
      out[o + 6] = b2 * high
      out[o + 7] = py * high + lift
      out[o + 8] = (c * c0 - s * a0) * wide
      out[o + 9] = (c * c1 - s * a1) * wide
      out[o + 10] = (c * c2 - s * a2) * wide
      out[o + 11] = (c * pz - s * px) * wide
    }
    const { tiltX, tiltZ } = this
    if (Math.abs(tiltX) + Math.abs(tiltZ) < 0.004) return
    for (let bone = 0; bone < BONES; bone++) {
      if (bone === BONE.prop && loose) continue
      const o = offset + bone * 12
      for (let k = o; k < o + 4; k++) out[k + 4] += tiltX * out[k] + tiltZ * out[k + 8]
    }
  }
}

