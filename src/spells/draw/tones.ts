import { Color } from 'three/webgpu'
import * as tsl from 'three/tsl'

const { cos, vec3 } = tsl as any

export type Tint = [number, number, number]

export const THIN = 1 / 64

export const tint = (hex: string): Tint => {
  const { r, g, b } = new Color(hex)
  return [r, g, b]
}

export const rainbow = (t: any): any => cos(vec3(0, 0.36, 0.68).add(t).mul(Math.PI * 2)).mul(0.5).add(0.5).max(0).pow(1.4)

const paint = new Color()

export const hueAt = (t: number, out: Tint): Tint => {
  paint.setHSL(((t % 1) + 1) % 1, 0.96, 0.6)
  out[0] = paint.r
  out[1] = paint.g
  out[2] = paint.b
  return out
}
