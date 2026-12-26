import { Color } from 'three/webgpu'
import { Fn, abs, floor, fract, fwidth, length, max, sin, smoothstep, vec2, vec3 } from './tsl'

const node = (hex: string) => {
  const { r, g, b } = new Color(hex)
  return vec3(r, g, b)
}

export const DEEP = node('#1f9fe8')
export const AQUA = node('#4cc6f7')
export const PALE = node('#a6ecff')
export const WHITE = node('#ffffff')

export const luck = (value: any) => fract(sin(value).mul(43758.5453))

export const streaks = (Fn as any)(([across, run, tall, seed]: [any, any, any, any]) => {
  const lane = across.add(seed.mul(7.3)).toVar()
  const id = floor(lane).toVar()
  const a = luck(id.mul(12.9898).add(seed.mul(78.2))).toVar()
  const along = run.add(a.mul(13)).toVar()
  const b = luck(floor(along).mul(39.346).add(id.mul(11.135)).add(seed)).toVar()
  const reach = max(abs(fract(along).sub(0.5)).sub(a.mul(0.14).add(0.16)), 0).mul(tall)
  const gap = length(vec2(fract(lane).sub(0.5), reach)).sub(b.mul(0.17).add(0.2))
  const soft = max(fwidth(lane), 0.004)
  return smoothstep(soft, soft.negate(), gap)
})
