import type * as THREE from 'three/webgpu'
import { clamp, dot, float, floor, max, mix, mod, normalize, texture, vec2, vec3 } from './tsl'
import { uSunColor, uSunDirection } from '../core/uniforms'
import type { Air } from './air'

export interface Sheet {
  a: THREE.Texture
  b: THREE.Texture
  columns: number
  rows: number
  peak: number
}

export interface Pose {
  right: any
  up: any
  towards: any
}

const read = (sheet: Sheet, spot: any) => ({ first: (texture as any)(sheet.a, spot).toVar(), second: (texture as any)(sheet.b, spot).toVar() })

export function sixWay(air: Air, sheet: Sheet, cell: any, at: any, pose: Pose, sun: any, blend?: { cell: any; share: any }) {
  const inside = clamp(at, 0.006, 0.994)
  const grid = vec2(sheet.columns, sheet.rows)
  const { first, second } = read(sheet, cell.add(inside).div(grid))
  if (blend) {
    const next = read(sheet, blend.cell.add(inside).div(grid))
    first.assign(mix(first, next.first, blend.share))
    second.assign(mix(second, next.second, blend.share))
  }
  const p = first.rgb.mul(first.rgb).mul(sheet.peak).toVar()
  const n = second.rgb.mul(second.rgb).mul(sheet.peak).toVar()
  const towardsSun = vec3(dot(uSunDirection, pose.right), dot(uSunDirection, pose.up), dot(uSunDirection, pose.towards).negate()).toVar()
  const plus = max(towardsSun, 0)
  const minus = max(towardsSun.negate(), 0)
  const key = dot(p, plus.mul(plus)).add(dot(n, minus.mul(minus)))
  const zenith = air.dome()
  const around = air.skyline(pose.towards.negate()).toVar()
  const fill = zenith.mul(p.y).add(around.mul(p.x.add(p.z).add(n.x).add(n.z))).add(around.mul(n.y).mul(0.42)).mul(2.09)
  return { light: (uSunColor as any).mul(key).mul(sun).mul(1.15).add(fill).toVar(), alpha: first.a, up: p.y, down: n.y, spread: p.x.add(p.z).add(n.x).add(n.z).add(p.y).add(n.y) }
}

export const frameCell = (sheet: { columns: number }, frame: any) => {
  const index = floor(frame).toVar()
  return vec2((mod as any)(index, sheet.columns), floor(index.div(sheet.columns)))
}

export const flatPose = (at: any, eye: any): Pose => {
  const towards = normalize(eye.sub(at)).toVar()
  const right = normalize(vec3(towards.z.add(0.0001), float(0), towards.x.negate())).toVar()
  return { right, up: towards.cross(right).toVar(), towards }
}

