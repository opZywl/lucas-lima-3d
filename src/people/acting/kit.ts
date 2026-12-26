import type { Grip } from '../body/puppet.ts'
import { ARM_L, ARM_R, BEND, BP, BR, BROW, BW, CURVE, FLIP, FP, FW, FX, FY, FZ, GAPE, HP, HR, HW, HX, HY, HZ, KNEE, LEG_L, LEG_R, LIFT, LOOK_X, LOOK_Y, LOOSE, NP, NR, NW, OPEN, PLANT, ROLL, SPREAD, SQ, SWING, TILT, TURN, TWIST, WIDE, WRIST, GH, GRIP, GX, GY, GZ, type Pose } from '../body/pose.ts'
import type { Shape } from '../body/shape.ts'

export interface Stage {
  t: number
  clock: number
  phase: number
  speed: number
  pace: number
  seed: number
  beat: number
  seat: number
  span: number
  lean: number
  air: number
  shape: Shape
  stand: number
  tall: number
}

export type Hand = 'open' | 'fist' | 'point'
export interface Foothold {
  x: number
  z: number
  out: number
}

export interface Plan {
  write(p: Pose, s: Stage): void
  fade?: number
  snap?: number
  hands?: [Hand, Hand]
  item?: string
  grip?: Grip
  feet?: [Foothold, Foothold]
  eyes?: number
  gaze?: number
  low?: boolean
  halo?: string
}

export interface Act {
  readonly write: (p: Pose, s: Stage) => void
  readonly fade: number
  readonly snap: number
  readonly hands: [Hand, Hand]
  readonly item: string
  readonly grip: Grip | null
  readonly feet: [Foothold, Foothold] | null
  readonly eyes: number
  readonly gaze: number
  readonly glance: number
  readonly low: boolean
  readonly halo: string
}

const OPEN_HANDS: [Hand, Hand] = ['open', 'open']

export const act = ({ write, fade = 0.28, snap = 1, hands = OPEN_HANDS, item = '', grip, feet, eyes = 0, gaze, low = false, halo = '' }: Plan): Act => ({
  write, fade, snap, hands, item, grip: grip ?? null, feet: feet ?? null, eyes, gaze: gaze ?? 0.7, glance: gaze ?? 1, low, halo
})

const TAU = Math.PI * 2
export const ARM = ARM_L - ARM_R
export const LEG = LEG_L - LEG_R
export const wave = (cycles: number) => Math.sin(cycles * TAU)
export const swell = (cycles: number) => 0.5 - 0.5 * Math.cos(cycles * TAU)
export const clamp = (v: number, low = 0, high = 1) => (v < low ? low : v > high ? high : v)
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (v: number) => {
  const t = clamp(v)
  return t * t * (3 - 2 * t)
}
export const ramp = (t: number, from: number, to: number) => ease((t - from) / (to - from))
export const during = (t: number, from: number, to: number, fade = 0.16) => ramp(t, from, from + fade) * (1 - ramp(t, to - fade, to))
export const arc = (t: number, from: number, to: number) => (t <= from || t >= to ? 0 : Math.sin(((t - from) / (to - from)) * Math.PI))
export const chance = (n: number, seed: number) => {
  const v = Math.sin(n * 127.1 + seed * 311.7 + 17.3) * 43758.5453
  return v - Math.floor(v)
}
export const drift = (t: number, seed: number) => (Math.sin(t * 1.13 + seed * 40) + Math.sin(t * 0.71 + seed * 91) * 0.8 + Math.sin(t * 1.97 + seed * 23) * 0.4) / 2.2
export const glance = (t: number, every: number, seed: number) => {
  const n = Math.floor(t / every)
  const u = t / every - n
  const a = chance(n - 1, seed)
  const b = chance(n, seed)
  return mix(a, b, ease(u * 9)) * 2 - 1
}
export const chatter = (t: number, seed: number) => clamp(Math.abs(Math.sin(t * 15.7 + seed * 9) * 0.6 + Math.sin(t * 9.1 + seed * 31) * 0.55) * (0.4 + 0.6 * swell(t * 0.43 + seed)) * 1.1)

export const sway = (p: Pose, base: number, swing: number, spread: number, bend: number, twist = -0.12, wrist = 0.12, turn = 0) => {
  p[base + SWING] = swing
  p[base + SPREAD] = spread
  p[base + BEND] = bend
  p[base + TWIST] = twist
  p[base + WRIST] = wrist
  p[base + TURN] = turn
}

export const hold = (p: Pose, base: number, x: number, y: number, z: number, amount = 1, head = 0) => {
  p[base + GRIP] = amount
  p[base + GX] = x
  p[base + GY] = y
  p[base + GZ] = z
  p[base + GH] = head
}

export const foot = (p: Pose, base: number, x: number, y: number, z: number, pitch = 0, out = 0.16, knee = 0) => {
  p[base + FX] = x
  p[base + FY] = y
  p[base + FZ] = z
  p[base + FP] = pitch
  p[base + FW] = out
  p[base + KNEE] = knee
}

export const mood = (p: Pose, curve: number, gape = 0, open = 1, brow = 0, tilt = 0, wide = 1) => {
  p[CURVE] = curve
  p[GAPE] = gape
  p[OPEN] = open
  p[BROW] = brow
  p[TILT] = tilt
  p[WIDE] = wide
}

export const foldArms = (p: Pose, amount = 1, high = 0) => {
  p[ARM_R + TWIST] = p[ARM_L + TWIST] = 0.5
  p[ARM_R + WRIST] = p[ARM_L + WRIST] = 0.1
  hold(p, ARM_R, -0.01, 0.035 + high, 0.2, amount)
  hold(p, ARM_L, -0.01, -0.035 + high, 0.165, amount)
}

export const breathe = (p: Pose, s: Stage, amount = 1) => {
  const air = wave(s.clock * 0.27 + s.seed)
  p[SQ] += 0.011 * air * amount
  p[BP] -= 0.018 * air * amount
  p[ARM_R + SPREAD] += 0.022 * air * amount
  p[ARM_L + SPREAD] += 0.022 * air * amount
}

export const shiftWeight = (p: Pose, s: Stage, amount = 1) => {
  const side = clamp(drift(s.clock * 0.42, s.seed) * 2.4, -1, 1)
  p[HX] += 0.034 * side * amount
  p[HR] -= 0.075 * side * amount
  p[BR] += 0.095 * side * amount
  p[NR] -= 0.05 * side * amount
  p[HY] -= 0.008 * amount
  return side
}

export const lookAbout = (p: Pose, s: Stage, amount = 1, every = 2.3) => {
  const yaw = glance(s.clock, every + s.seed, s.seed)
  const early = glance(s.clock + 0.12, every + s.seed, s.seed)
  const pitch = glance(s.clock * 0.8 + 3, every + 0.7, s.seed + 0.5)
  p[NW] += yaw * 0.62 * amount
  p[BW] += yaw * 0.14 * amount
  p[NP] += pitch * 0.13 * amount
  p[LOOK_X] += clamp((early - yaw) * 2 + yaw * 0.35, -1, 1) * -amount
  p[LOOK_Y] += -pitch * 0.3 * amount
  p[BROW] += Math.max(0, -pitch) * 0.4 * amount
}

export const hipJoint = (s: Stage) => s.seat / s.tall + 0.115 * (0.7 + 0.3 * s.shape.hips[1])

export const seatedLegs = (p: Pose, s: Stage, part: number, x: number, reach: number, lift = 0, out = 0.12, pitch = 0) => {
  const thigh = 0.225 * s.shape.stride
  const ankle = 0.1 * s.shape.foot
  const hip = hipJoint(s) - 0.05 * s.shape.torso
  const down = hip - thigh * 0.99 * 0.98 - ankle
  const drop = Math.max(0, down) + lift
  const low = clamp((hip - ankle - drop) / (thigh * 1.98), 0, 0.98)
  const ahead = hip - ankle - drop > thigh * 0.4 ? thigh * (1 - 0.1 * low) + reach : thigh * 1.7 + reach
  foot(p, part, x, drop, ahead, pitch, out, 0)
}

export { ARM_L, ARM_R, BEND, BP, BR, BROW, BW, CURVE, FLIP, FP, FW, FX, FY, FZ, GAPE, HP, HR, HW, HX, HY, HZ, KNEE, LEG_L, LEG_R, LIFT, LOOK_X, LOOK_Y, LOOSE, NP, NR, NW, OPEN, PLANT, ROLL, SPREAD, SQ, SWING, TILT, TURN, TWIST, WIDE, WRIST }
