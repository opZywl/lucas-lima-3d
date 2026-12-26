export const BONE = {
  hips: 0, spine: 1, chest: 2, head: 3, tuft: 4,
  armR: 5, elbowR: 6, foreR: 7, handR: 8,
  armL: 9, elbowL: 10, foreL: 11, handL: 12,
  legR: 13, kneeR: 14, shinR: 15, footR: 16,
  legL: 17, kneeL: 18, shinL: 19, footL: 20,
  prop: 21, halo: 22
} as const

export type BoneName = keyof typeof BONE
export const BONES = 23

export const REST = new Float64Array([
  0, 0.6, 0, 0, 0.72, 0, 0, 0.9, 0, 0, 1.165, 0, 0, 1.5, 0.12,
  0.158, 1.055, 0, 0.352, 1.055, 0, 0.352, 1.055, 0, 0.525, 1.055, 0,
  -0.158, 1.055, 0, -0.352, 1.055, 0, -0.352, 1.055, 0, -0.525, 1.055, 0,
  0.09, 0.55, 0, 0.09, 0.325, 0, 0.09, 0.325, 0, 0.09, 0.1, 0,
  -0.09, 0.55, 0, -0.09, 0.325, 0, -0.09, 0.325, 0, -0.09, 0.1, 0,
  0, 0, 0, 0, 0, 0
])

export const HIPS_Y = 0.6
export const CHEST_Y = 0.9
export const HEAD_Y = 1.165
export const UPPER_ARM = 0.194
export const FOREARM = 0.173
export const THIGH = 0.225
export const SHIN = 0.225
export const ANKLE = 0.1
export const HIP_DROP = 0.05
export const HIP_WIDE = 0.09
