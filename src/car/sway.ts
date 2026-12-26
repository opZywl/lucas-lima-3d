import { Matrix4, Vector3 } from 'three/webgpu'
import type { Beat } from './beat.ts'
import { BANNER, CORNERS, FLAG, WHIP, boneOf } from './bones.ts'
import { hinge, type Rig, type Spot } from './rig.ts'
import { Spring, clamp, smooth, turnOf } from './springs.ts'

export const ROD = { x: -0.72, y: 1.47, z: 1.46, long: 0.37 }
export const CLOTH = { flag: { root: [-0.72, 2.75, 1.46] as Spot, long: 0.175 }, banner: { root: [0, 2.82, 0.32] as Spot, long: 0.25 } }
const FLAPS: Spot[] = [[-0.86, 0.7, -0.665], [0.86, 0.7, -0.665], [-0.86, 0.88, 1.87], [0.86, 0.88, 1.87]]
const HANG: Spot = [0, 1.83, -0.5]
const WIPERS: Spot[] = [[-0.13, 1.415, -0.872], [0.45, 1.415, -0.872]]
export const SWEEP = 1.72
const LEANING = 0.147

const RODS = Array.from({ length: WHIP }, (_, i) => boneOf(`whip_${i}`))
const FLAGS = Array.from({ length: FLAG }, (_, i) => boneOf(`flag_${i}`))
const BANNERS = Array.from({ length: BANNER }, (_, i) => boneOf(`banner_${i}`))
const FLAPPED = CORNERS.map((corner) => boneOf(`flap_${corner}`))
const ARMS = [boneOf('wiper_l'), boneOf('wiper_r')]
const CHARM = boneOf('charm')

class Cloth {
  #bones: number[]
  #root: Spot
  #long: number
  #loose: number
  #yaw = new Spring(1.5, 0.2)
  #droop = new Spring(1.3, 0.24)
  #heading = 0
  #wave = 0
  #at = new Vector3()
  #along = new Vector3()
  #across = new Vector3()
  #over = new Vector3()
  #matrix = new Matrix4()

  constructor(bones: number[], { root, long }: { root: Spot; long: number }, loose: number) {
    this.#bones = bones
    this.#root = root
    this.#long = long
    this.#loose = loose
  }

  step(rig: Rig, now: Beat, base: Matrix4, size = 1) {
    const { air, dt, up, calm } = now
    const flow = Math.hypot(air.x, air.z)
    if (flow > 0.6) this.#heading += turnOf(Math.atan2(air.x, air.z) - this.#heading) * (1 - Math.exp(-dt * (1.5 + flow * 0.4)))
    const yaw = this.#yaw.step(clamp(this.#heading, -40, 40), dt)
    this.#droop.speed += clamp(now.push.y, -2, 3) * 0.7
    const droop = this.#droop.step(1.12 * (1 - smooth(flow, 0.4, 7)), dt)
    this.#wave += dt * Math.min(24, 5 + flow * 0.75)
    const swing = (0.26 + 0.2 * smooth(flow, 1, 16)) * this.#loose * calm
    const [x, y, z] = this.#root
    const at = this.#at.set(x, y, z).applyMatrix4(base)
    const matrix = this.#matrix
    for (let k = 0; k < this.#bones.length; k++) {
      const turn = yaw + 0.3 * Math.sin(this.#wave * 0.31) * this.#loose + Math.sin(this.#wave - k * 1.15) * swing * (0.55 + k * 0.32)
      const fall = clamp(droop + Math.sin(this.#wave * 0.7 - k) * 0.12 * this.#loose, -0.5, 1.4)
      const along = this.#along.set(Math.sin(turn) * Math.cos(fall), 0, Math.cos(turn) * Math.cos(fall)).addScaledVector(up, -Math.sin(fall)).normalize()
      const over = this.#over.copy(up).addScaledVector(this.#across.set(Math.cos(turn), 0, -Math.sin(turn)), 0.42 * Math.sin(this.#wave * 0.5 - k * 0.8) * this.#loose)
      const across = this.#across.crossVectors(over, along).normalize()
      over.crossVectors(along, across)
      matrix.makeBasis(across, over, along).setPosition(at)
      if (size !== 1) for (let i = 0; i < 12; i++) matrix.elements[i] *= size
      const e = matrix.elements
      const deep = z + k * this.#long
      e[12] -= e[0] * x + e[4] * y + e[8] * deep
      e[13] -= e[1] * x + e[5] * y + e[9] * deep
      e[14] -= e[2] * x + e[6] * y + e[10] * deep
      rig.put(this.#bones[k], matrix)
      at.addScaledVector(along, this.#long * size)
    }
  }
}

export class Sway {
  readonly pole = new Matrix4()
  #whip = [new Spring(1.55, 0.055), new Spring(1.55, 0.055)]
  #buzz = [new Spring(5.4, 0.05), new Spring(5.1, 0.05)]
  #flaps = FLAPS.map((_, i) => new Spring(2.7 + (i % 2) * 0.22, 0.13))
  #charm = [new Spring(1.15, 0.055), new Spring(1.05, 0.055)]
  #flag = new Cloth(FLAGS, CLOTH.flag, 1)
  #banner = new Cloth(BANNERS, CLOTH.banner, 0.75)
  #matrix = new Matrix4()
  #frame = new Matrix4()
  #at = new Vector3()

  knock(force: number) {
    this.#whip[0].speed += force
    this.#whip[1].speed += force * 0.6
  }

  step(rig: Rig, now: Beat, wiped: number) {
    this.#rod(rig, now)
    this.#flag.step(rig, now, this.pole)
    const { dt, push, car, body, up, calm } = now
    const rush = Math.min(0.55, car.speed * 0.014)
    for (let i = 0; i < 4; i++) {
      const flap = this.#flaps[i]
      flap.speed += clamp(push.z, -3, 3) * 0.95 + clamp(push.y, -3, 4) * (i % 2 ? 0.8 : 0.95)
      flap.step(-(car.reverse ? -rush : rush) + Math.sin(now.time * (13 + i * 1.7)) * 0.05 * Math.min(1, car.speed / 12) * calm, dt)
      rig.put(FLAPPED[i], hinge(this.#matrix, body, FLAPS[i], flap.hold(-0.95, 0.75), 0, 0))
    }
    const [nod, roll] = this.#charm
    nod.speed += clamp(push.z, -3, 3) * 1.15
    roll.speed += clamp(-push.x, -3, 3) * 1.15
    nod.step(Math.asin(clamp(up.z, -0.95, 0.95)), dt)
    roll.step(-Math.asin(clamp(up.x, -0.95, 0.95)), dt)
    rig.put(CHARM, hinge(this.#matrix, body, HANG, nod.hold(-1.2, 1.2), Math.sin(now.time * 0.9) * 0.35 * calm, roll.hold(-1.2, 1.2)))
    for (let i = 0; i < 2; i++) {
      const [x, y, z] = WIPERS[i]
      const out = this.#matrix.makeRotationX(LEANING).multiply(this.#frame.makeRotationZ(-wiped * SWEEP)).multiply(this.#frame.makeRotationX(-LEANING))
      const e = out.elements
      out.setPosition(x - (e[0] * x + e[4] * y + e[8] * z), y - (e[1] * x + e[5] * y + e[9] * z), z - (e[2] * x + e[6] * y + e[10] * z))
      rig.put(ARMS[i], out.premultiply(body))
    }
  }

  banner(rig: Rig, now: Beat, base: Matrix4, size: number) {
    this.#banner.step(rig, now, base, size)
  }

  #rod(rig: Rig, now: Beat) {
    const { dt, push, body, car, calm } = now
    const [sideways, back] = this.#whip
    const [buzzX, buzzZ] = this.#buzz
    const gust = Math.min(1, car.speed / 40)
    sideways.speed += clamp(-push.x, -3, 3) * 1.9
    back.speed += clamp(push.z, -3, 3) * 1.9
    buzzX.speed += clamp(-push.x, -3, 3) * 2.4 + clamp(push.y, -3, 5) * 2.1
    buzzZ.speed += clamp(push.z, -3, 3) * 2.4 - clamp(push.y, -3, 5) * 1.5
    sideways.step(Math.sin(now.time * 1.7) * 0.03 * calm, dt)
    back.step(0.04 + gust * 0.62 + Math.sin(now.time * 9.1) * 0.03 * gust * calm, dt)
    buzzX.step(0, dt)
    buzzZ.step(0, dt)
    const a = sideways.hold(-1.25, 1.25)
    const b = back.hold(-1.25, 1.25)
    const c = buzzX.hold(-0.9, 0.9)
    const d = buzzZ.hold(-0.9, 0.9)
    const at = this.#at.set(ROD.x, ROD.y, ROD.z)
    const matrix = this.#matrix
    for (let k = 0; k < WHIP; k++) {
      const t = k / (WHIP - 1)
      const bend = 0.16 + t * 0.84
      const ripple = Math.sin(t * Math.PI * 1.45) * 0.75
      matrix.makeRotationX(b * bend + d * ripple).multiply(this.#frame.makeRotationZ(-(a * bend + c * ripple)))
      const e = matrix.elements
      const up = ROD.y + k * ROD.long
      matrix.setPosition(at.x - (e[0] * ROD.x + e[4] * up + e[8] * ROD.z), at.y - (e[1] * ROD.x + e[5] * up + e[9] * ROD.z), at.z - (e[2] * ROD.x + e[6] * up + e[10] * ROD.z))
      at.set(at.x + e[4] * ROD.long, at.y + e[5] * ROD.long, at.z + e[6] * ROD.long)
      matrix.premultiply(body)
      if (k === WHIP - 1) this.pole.copy(matrix)
      rig.put(RODS[k], matrix)
    }
  }

  reset() {
    for (const spring of [...this.#whip, ...this.#buzz, ...this.#flaps, ...this.#charm]) spring.reset(spring.value * 0.4)
  }
}
