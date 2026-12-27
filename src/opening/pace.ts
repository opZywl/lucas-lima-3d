type Point = readonly [side: number, up: number, back: number]

export interface View {
  eye: Point
  look: Point
  fov: number
}

const EYE: Point = [4.5, 2.85, 7.7]
const LOOK: Point = [0.1, 0.92, 0.1]
const TALL = 36
const WIDE = 6.4

const ahead = LOOK.map((value, i) => value - EYE[i])
const far = Math.hypot(...ahead)
const [ax, ay, az] = ahead.map((value) => value / far)
const level = Math.hypot(ax, az)
const right = [-az / level, 0, ax / level]
const up = [right[1] * az - right[2] * ay, right[2] * ax - right[0] * az, right[0] * ay - right[1] * ax]

export const STAND = -0.02

export const flat = ([side, high, back]: Point): [number, number] => {
  const [x, y, z] = [side - EYE[0], high - EYE[1], back - EYE[2]]
  const depth = x * ax + y * ay + z * az
  return [(x * right[0] + y * right[1] + z * right[2]) / depth, (x * up[0] + y * up[1] + z * up[2]) / depth]
}

export const shotOf = (aspect: number): View => ({ eye: EYE, look: LOOK, fov: Math.max(TALL, (Math.atan(WIDE / 2 / far / aspect) * 360) / Math.PI) })

const NEAR = 6.5
const HOP = 0.62
const POWER = 2.25

export const front = (seconds: number) => NEAR * (Math.max(0, seconds) / HOP) ** POWER

export const lastOf = (metres: number) => HOP * (metres / NEAR) ** (1 / POWER)

export const climb = (share: number) => 1 - (1 - Math.min(1, Math.max(0, share))) ** 2.2
