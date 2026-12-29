import { cos, dot, float, sin, smoothstep, step, vec2 } from 'three/tsl'
import { uTime } from '../core/uniforms'
import { GRAVITY, SWELLS } from './waves'

const angleOf = (wave: (typeof SWELLS)[number], xz: any): any => {
  const k = (Math.PI * 2) / wave.length
  return (dot(vec2(wave.x, wave.z), xz) as any).mul(k).sub((uTime as any).mul(Math.sqrt(GRAVITY * k))).add(wave.phase)
}

export const swellAt = (xz: any, level: any, depth: any) => {
  const calm = smoothstep(0.4, 9, depth).mul(0.92).add(0.08)
  let pushed: any = vec2(0)
  for (const wave of SWELLS) pushed = pushed.add(vec2(wave.x, wave.z).mul((cos as any)(angleOf(wave, xz)).mul(wave.height * wave.sharp)))
  const under = xz.sub(pushed.mul(calm)).toVar()
  let sum: any = float(0)
  for (const wave of SWELLS) sum = sum.add((sin as any)(angleOf(wave, under)).mul(wave.height))
  return sum.mul(calm).mul(step(level, 0.05))
}
