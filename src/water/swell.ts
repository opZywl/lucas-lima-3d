import { dot, float, sin, smoothstep, step, vec2 } from 'three/tsl'
import { uTime } from '../core/uniforms'
import { GRAVITY, SWELLS } from './waves'

export const swellAt = (xz: any, level: any, depth: any) => {
  let sum: any = float(0)
  for (const wave of SWELLS) {
    const k = (Math.PI * 2) / wave.length
    sum = sum.add(sin(dot(vec2(wave.x, wave.z), xz).mul(k).sub((uTime as any).mul(Math.sqrt(GRAVITY * k))).add(wave.phase)).mul(wave.height))
  }
  const calm = smoothstep(0.4, 9, depth).mul(0.92).add(0.08)
  return sum.mul(calm).mul(step(level, 0.05))
}
