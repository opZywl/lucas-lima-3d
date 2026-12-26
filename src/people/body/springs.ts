import { ARM_L, ARM_R, BROW, BP, BR, BW, CHANNELS, CURVE, FLIP, FP, FW, FX, FY, FZ, GAPE, GH, GRIP, GX, GY, GZ, HP, HR, HW, HX, HY, HZ, KNEE, LEG_L, LEG_R, LIFT, LOOK_X, LOOK_Y, LOOSE, NP, NR, NW, OPEN, PLANT, ROLL, SQ, TILT, TURN, WIDE, WRIST, type Pose } from './pose.ts'
import { REAL } from '../real.ts'

const PACE = new Float32Array(CHANNELS).fill(22)
const CALM = new Float32Array(CHANNELS).fill(0.62)

const tune = (channels: readonly number[], pace: number, calm: number) => {
  for (const channel of channels) {
    PACE[channel] = pace
    CALM[channel] = calm
  }
}

tune([HX, HZ], 20, 0.8)
tune([HY, LIFT], 26, 0.66)
tune([HP, HW, HR], 20, 0.7)
tune([BP, BW, BR], 19, 0.6)
tune([NP, NW, NR], 17, 0.55)
tune([SQ], 30, 0.36)
tune([FLIP, ROLL], 14, 0.8)
tune([LOOSE, PLANT], 26, 1)
tune([OPEN, BROW, TILT, CURVE, GAPE, WIDE], 40, 0.8)
tune([LOOK_X, LOOK_Y], 34, 0.9)
for (const arm of [ARM_R, ARM_L]) {
  tune([arm, arm + 1, arm + 2, arm + 3], 23, 0.58)
  tune([arm + WRIST, arm + TURN], 20, 0.5)
  tune([arm + GRIP, arm + GH], 20, 0.95)
  tune([arm + GX, arm + GY, arm + GZ], 25, 0.62)
}
for (const leg of [LEG_R, LEG_L]) {
  tune([leg + FX, leg + FY, leg + FZ], 24, 0.72)
  tune([leg + FP, leg + FW, leg + KNEE], 24, 0.7)
}

const STEP = 1 / 90
const REST = 1e-5
const SLOW = 1e-3

export class Springs {
  readonly now: Pose = new Float32Array(CHANNELS)
  readonly rate = new Float32Array(CHANNELS)
  snap = REAL
  #fresh = true

  wake() {
    this.#fresh = true
  }

  set(channel: number, value: number, rate = 0) {
    this.now[channel] = value
    this.rate[channel] = rate
  }

  shove(channel: number, rate: number) {
    this.rate[channel] += rate
  }

  follow(goal: Pose, dt: number, most = 8) {
    const { now, rate, snap } = this
    if (this.#fresh) {
      now.set(goal)
      rate.fill(0)
      this.#fresh = false
      return
    }
    const steps = Math.min(most, Math.max(1, Math.ceil(dt / STEP)))
    const h = dt / steps
    for (let i = 0; i < CHANNELS; i++) {
      let x = now[i]
      let v = rate[i]
      const to = goal[i]
      const off = to - x
      if (off < REST && off > -REST && v < SLOW && v > -SLOW) continue
      const w = PACE[i] * snap
      const c = 2 * CALM[i] * w
      const k = w * w
      const brake = 1 / (1 + c * h + k * h * h)
      for (let n = 0; n < steps; n++) {
        v = (v + k * h * (to - x)) * brake
        x += v * h
      }
      now[i] = x
      rate[i] = v
    }
  }
}
