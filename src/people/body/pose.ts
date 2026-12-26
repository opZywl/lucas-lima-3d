export const HX = 0
export const HY = 1
export const HZ = 2
export const HP = 3
export const HW = 4
export const HR = 5
export const BP = 6
export const BW = 7
export const BR = 8
export const NP = 9
export const NW = 10
export const NR = 11
export const SQ = 12
export const FLIP = 13
export const ROLL = 14
export const LIFT = 15
export const LOOSE = 16
export const PLANT = 17

export const ARM_R = 18
export const ARM_L = 29
export const SWING = 0
export const SPREAD = 1
export const TWIST = 2
export const BEND = 3
export const WRIST = 4
export const TURN = 5
export const GRIP = 6
export const GX = 7
export const GY = 8
export const GZ = 9
export const GH = 10

export const LEG_R = 40
export const LEG_L = 46
export const FX = 0
export const FY = 1
export const FZ = 2
export const FP = 3
export const FW = 4
export const KNEE = 5

export const OPEN = 52
export const LOOK_X = 53
export const LOOK_Y = 54
export const BROW = 55
export const TILT = 56
export const CURVE = 57
export const GAPE = 58
export const WIDE = 59

export const CHANNELS = 60
export type Pose = Float32Array

export const makePose = (): Pose => new Float32Array(CHANNELS)

const NEUTRAL = makePose()
NEUTRAL[PLANT] = 1
NEUTRAL[OPEN] = 1
NEUTRAL[CURVE] = 0.45
NEUTRAL[WIDE] = 1
for (const arm of [ARM_R, ARM_L]) {
  NEUTRAL[arm + SWING] = 0.04
  NEUTRAL[arm + SPREAD] = 0.2
  NEUTRAL[arm + BEND] = 0.38
  NEUTRAL[arm + TWIST] = -0.12
  NEUTRAL[arm + WRIST] = 0.12
}
for (const leg of [LEG_R, LEG_L]) {
  NEUTRAL[leg + FX] = 0.012
  NEUTRAL[leg + FW] = 0.16
}

export const resetPose = (pose: Pose) => void pose.set(NEUTRAL)

export const mixPose = (out: Pose, from: Pose, to: Pose, w: number) => {
  for (let i = 0; i < CHANNELS; i++) out[i] = from[i] + (to[i] - from[i]) * w
}

const UPPER = new Uint8Array(CHANNELS)
for (let i = BP; i <= NR; i++) UPPER[i] = 1
for (let i = ARM_R; i < LEG_R; i++) UPPER[i] = 1
for (let i = OPEN; i < CHANNELS; i++) UPPER[i] = 1

export const mixUpper = (out: Pose, to: Pose, w: number) => {
  for (let i = 0; i < CHANNELS; i++) if (UPPER[i]) out[i] += (to[i] - out[i]) * w
}
