import { clamp } from '../ease.ts'

export interface Ewe {
  x: number
  z: number
  vx: number
  vz: number
  yaw: number
  hop: number
  home: boolean
  fly: number
  grazing: number
  wall: number
}

export interface Pen {
  x: number
  z: number
  radius: number
  dx: number
  dz: number
}

const FEAR = 10
const RUN = 5.6
const WALK = 0.7
const CALL = 16

export const ewe = (x: number, z: number, random: () => number): Ewe => ({ x, z, vx: 0, vz: 0, yaw: random() * Math.PI * 2, hop: random(), home: false, fly: 0, grazing: random() * 4, wall: 0 })

const turnTo = (from: number, to: number, most: number) => {
  const gap = Math.atan2(Math.sin(to - from), Math.cos(to - from))
  return from + clamp(gap, -most, most)
}

export function stepFlock(flock: readonly Ewe[], car: { x: number; z: number; pace: number }, pen: Pen, dt: number): number {
  let came = 0
  for (const own of flock) {
    if (own.fly > 0) {
      own.fly -= dt
      own.x += own.vx * dt
      own.z += own.vz * dt
      continue
    }
    let ax = 0
    let az = 0
    const cx = own.x - car.x
    const cz = own.z - car.z
    const away = Math.hypot(cx, cz) || 0.01
    const fear = FEAR + Math.min(4, car.pace * 0.4)
    const px = pen.x - own.x
    const pz = pen.z - own.z
    const near = Math.hypot(px, pz) || 0.01
    if (own.home) {
      const loose = near > pen.radius * 0.55 ? 1 : 0
      ax += (px / near) * loose * 3
      az += (pz / near) * loose * 3
      ax += Math.sin(own.grazing * 1.7 + own.x) * 0.5
      az += Math.cos(own.grazing * 1.3 + own.z) * 0.5
    } else {
      if (away < fear) {
        const push = (1 - away / fear) ** 0.7 * 8.5
        ax += (cx / away) * push
        az += (cz / away) * push
      }
      const gateX = pen.x + pen.dx * (pen.radius + 1.5) - own.x
      const gateZ = pen.z + pen.dz * (pen.radius + 1.5) - own.z
      const gate = Math.hypot(gateX, gateZ) || 0.01
      const front = -(px * pen.dx + pz * pen.dz)
      if (near < pen.radius + CALL && front > pen.radius * 0.6) {
        const straight = Math.abs(px * pen.dz - pz * pen.dx) < 2.2
        const tug = away < fear ? 7 : 2.6
        ax += straight ? (px / near) * tug : (gateX / gate) * tug
        az += straight ? (pz / near) * tug : (gateZ / gate) * tug
      } else if (near < pen.radius + 1.6) {
        ax -= (px / near) * 10
        az -= (pz / near) * 10
      }
      if (own.wall) {
        ax += Math.sin(own.yaw + own.wall * 1.9) * -7
        az += Math.cos(own.yaw + own.wall * 1.9) * -7
      }
    }
    for (const other of flock) {
      if (other === own || other.home !== own.home) continue
      const ox = own.x - other.x
      const oz = own.z - other.z
      const gap = Math.hypot(ox, oz) || 0.01
      if (gap < 1.9) {
        ax += (ox / gap) * (1.9 - gap) * 5
        az += (oz / gap) * (1.9 - gap) * 5
      } else if (!own.home && gap < 14 && away < fear * 1.4) {
        ax -= (ox / gap) * 0.8
        az -= (oz / gap) * 0.8
      }
    }
    own.grazing += dt
    const hurry = Math.hypot(ax, az)
    if (hurry < 0.35) {
      const stroll = Math.sin(own.grazing * 0.9 + own.hop * 9) > 0.3 ? WALK : 0
      ax = -Math.sin(own.yaw + Math.sin(own.grazing * 0.7) * 0.9) * stroll
      az = -Math.cos(own.yaw + Math.sin(own.grazing * 0.7) * 0.9) * stroll
    }
    const top = own.home ? 1.6 : RUN
    const keep = Math.exp(-2.6 * dt)
    own.vx = own.vx * keep + ax * (1 - keep) * 1.25
    own.vz = own.vz * keep + az * (1 - keep) * 1.25
    const pace = Math.hypot(own.vx, own.vz)
    if (pace > top) {
      own.vx *= top / pace
      own.vz *= top / pace
    }
    own.x += own.vx * dt
    own.z += own.vz * dt
    if (pace > 0.25) own.yaw = turnTo(own.yaw, Math.atan2(-own.vx, -own.vz), 9 * dt)
    own.hop += dt * (1.2 + Math.min(pace, top) * 0.62)
    if (!own.home && Math.hypot(pen.x - own.x, pen.z - own.z) < pen.radius * 0.62) {
      own.home = true
      came++
    }
  }
  return came
}
