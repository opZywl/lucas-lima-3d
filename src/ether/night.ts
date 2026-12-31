import type * as THREE from 'three/webgpu'
import * as tsl from 'three/tsl'
import { uTime } from '../core/uniforms.ts'
import { tint } from './dials.ts'

const { cameraProjectionMatrix, float, floor, fract, length, max, mix, normalize, screenSize, sin, smoothstep, step, texture, vec2, vec3 } = tsl as any

interface Look {
  noise: THREE.Texture
  ray: any
  tall: any
  up: any
  spot: any
  far: any
  heart: any
  deep?: number
  plain?: boolean
}

const dice = (c: any) => fract(sin(vec3(c.dot(vec3(127.1, 311.7, 74.7)), c.dot(vec3(269.5, 183.3, 246.1)), c.dot(vec3(113.5, 271.9, 124.6)))).mul(43758.5453))

const specks = (way: any, grid: number, size: number, grain: any, seed: number, bare: number) => {
  const p = way.mul(grid).toVar()
  const cell = floor(p).toVar()
  const inner = p.sub(cell).sub(0.5).abs().toVar()
  const h = dice(cell.add(seed)).toVar()
  const star = normalize(cell.add(h.mul(0.56).add(0.22))).mul(grid)
  const away = length(p.sub(star)).div(grid)
  const own = h.x.mul(h.x).mul(1.5).add(0.55).mul(size).toVar()
  const r = max(own, grain).toVar()
  const twinkle = sin(uTime.mul(h.z.mul(1.3).add(0.5)).add(h.x.mul(40))).mul(0.32).add(0.68)
  const kept = smoothstep(0.5, 0.44, max(inner.x, max(inner.y, inner.z)))
  return smoothstep(r, r.mul(0.15), away).mul(own.div(r).pow2()).mul(step(bare, h.y)).mul(twinkle).mul(kept)
}

export const starry = ({ noise, ray, tall, up, spot, far, heart, deep = 16, plain = false }: Look): any => {
  const chart = vec2(ray.x.add(ray.y.mul(0.37)), ray.z.sub(ray.y.mul(0.61))).toVar()
  const broad = texture(noise, chart.mul(0.62).add(vec2(uTime.mul(0.0019), uTime.mul(-0.0012)))).r.toVar()
  const fine = plain ? broad : texture(noise, chart.mul(1.7).add(vec2(broad.mul(0.22), uTime.mul(0.0026)))).g.toVar()
  const cloud = broad.mul(0.62).add(fine.mul(0.38)).toVar()
  const night = mix(tint('#24509c'), tint('#141c5c'), tall).mul(up.mul(0.5).add(0.62)).toVar()
  night.addAssign(mix(tint('#2f46c4'), tint('#8a4fe0'), smoothstep(0.4, 0.75, fine)).mul(smoothstep(0.42, 0.72, cloud)).mul(0.62))
  night.addAssign(tint('#ff9fd0').mul(smoothstep(0.66, 0.84, cloud)).mul(0.34))
  if (plain) return night
  const grain = float(2.3).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y)).toVar()
  const near = normalize(spot.sub(heart).add(ray.mul(deep))).toVar()
  const few = specks(near, 9, 0.0085, grain.mul(far).div(deep + 4), 31, 0.42)
  const many = specks(ray, 34, 0.0011, grain, 7, 0.3).add(specks(ray, 61, 0.0007, grain.mul(0.8), 19, 0.36).mul(0.6))
  night.addAssign(tint('#fff0cc').mul(few.mul(1.7)).add(tint('#cfe2ff').mul(many.mul(1.15))))
  return night
}
