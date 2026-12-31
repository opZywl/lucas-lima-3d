import { Vector3 } from 'three/webgpu'
import { Fn, cameraPosition, cameraWorldMatrix, color, dot, float, mix, normalView, normalWorld, output, positionViewDirection, positionWorld, sin, smoothstep, step, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { uTime } from '../../core/uniforms.ts'

const DEEP = '#070824'
const DUSK = '#3a1f8f'
const TIDE = '#0f6f9c'
const ROSE = '#c04fa8'
const HAZE = '#a9d2ff'
const SEAM = '#d9f1ff'
const FAR = 2.4
const LUMA = [0.2126, 0.7152, 0.0722] as const
const KNEE = 0.6
const SQUASH = 1.5

const tone = color as any
const wave = sin as any

export interface Cloaking {
  veil: any
  rim: any
  lamp: any
  power: any
  root: any
}

export const cloaking = (): Cloaking => ({ veil: uniform(1), rim: uniform(1), lamp: uniform(new Vector3()), power: uniform(1), root: uniform(new Vector3()) })

const layer = (q: any, cells: number, keep: number, size: number) => {
  const p: any = q.mul(cells).toVar()
  const cell: any = p.floor().toVar()
  const seed: any = wave(cell.x.mul(12.989).add(cell.y.mul(78.233))).mul(4375.85).fract().toVar()
  const one: any = seed.mul(17.31).fract().toVar()
  const two: any = seed.mul(41.73).fract().toVar()
  const off: any = p.fract().sub(vec2(one.mul(0.5).add(0.25), two.mul(0.5).add(0.25)))
  const wide: any = two.mul(two).mul(0.75).add(0.45).mul(size)
  const shine: any = (smoothstep as any)(wide, 0, off.length()).toVar()
  const pulse: any = wave((uTime as any).mul(one.mul(1.7).add(0.7)).add(seed.mul(60))).mul(0.3).add(0.7)
  return shine.mul(shine).mul((step as any)(keep, seed.mul(91.7).fract())).mul(pulse)
}

export const starry = ({ root }: Cloaking): any => (Fn as any)(() => {
  const from: any = (positionWorld as any).sub(cameraPosition as any).toVar()
  const far: any = from.length().toVar()
  const at: any = (positionWorld as any).sub(root).add(from.div(far).mul(FAR)).toVar()
  const side: any = (cameraWorldMatrix as any).mul(vec4(1, 0, 0, 0)).xyz
  const q: any = vec2((dot as any)(at, side), at.y).toVar()
  const time: any = uTime
  const a: any = wave(q.x.mul(2.3).add(wave(q.y.mul(3.1).add(time.mul(0.13))).mul(1.4)).add(time.mul(0.07))).mul(0.5).add(0.5)
  const b: any = wave(q.y.mul(2.7).sub(wave(q.x.mul(3.7).sub(time.mul(0.11))).mul(1.2))).mul(0.5).add(0.5)
  const fog: any = mix(tone(DEEP), tone(DUSK), a.mul(a).mul(0.85)).toVar()
  fog.assign(mix(fog, tone(TIDE), b.mul(b).mul(a.oneMinus()).mul(0.8)))
  fog.addAssign(tone(ROSE).mul(a.mul(b).mul(a.mul(b)).mul(0.5)))
  const small: any = layer(q, 13, 0.5, 0.26).mul((smoothstep as any)(19, 8, far))
  const big: any = layer(q.add(vec2(3.7, 1.9)), 5, 0.5, 0.2)
  return fog.mul(0.8).add(vec3(1, 0.95, 0.84).mul(small.mul(0.85).add(big.mul(2.3))))
})()

export function hidden({ veil, rim }: Cloaking, high: any, seat: any) {
  const time: any = uTime
  const wisp: any = wave(seat.x.mul(9.1).add(wave(seat.y.mul(7.3).sub(time.mul(0.9))).mul(1.7))).mul(wave(seat.z.mul(8.3).add(seat.y.mul(5.1)).add(time.mul(0.6)))).mul(0.5).add(0.5).toVar()
  const front: any = (veil as any).oneMinus().mul(1.08).toVar()
  const at: any = high.mul(0.8).add(wisp.mul(0.2)).add(0.03).toVar()
  const left: any = front.sub(at).toVar()
  const facing: any = dot(normalView, positionViewDirection).abs().clamp(0, 1).oneMinus().toVar()
  const heat: any = wave(seat.y.mul(17).sub(time.mul(3.1)).add(wave(seat.x.mul(6).add(seat.z.mul(5))).mul(2.2))).mul(0.5).add(0.5).toVar()
  const line: any = facing.add(heat.mul(0.14)).toVar()
  const seen: any = left.greaterThan(0).toVar()
  const ghost: any = line.greaterThan(float(1.13).sub((rim as any).mul(0.27)))
  return { seen, left, facing, heat, mask: seen.or(ghost) }
}

export function lamplight({ lamp, power }: Cloaking, base: any) {
  const way: any = (lamp as any).sub(positionWorld as any).toVar()
  const far: any = way.length().max(0.05).toVar()
  const lit: any = dot(normalWorld as any, way.div(far)).mul(0.6).add(0.4).clamp(0, 1)
  return base.mul(vec3(1, 0.62, 0.27)).mul(lit).mul(float(1).div(far.mul(far).mul(2.2).add(0.85))).mul(power as any)
}

export const eased = (share: any): any => (Fn as any)(() => {
  const seen: any = (output as any).toVar()
  const bright: any = (dot as any)(seen.rgb, vec3(...LUMA)).max(0.001).toVar()
  const over: any = bright.sub(KNEE).max(0).toVar()
  const calm: any = bright.min(KNEE).add(over.div(over.mul(SQUASH).add(1))).div(bright)
  return vec4(seen.rgb.mul(mix(float(1), calm, share)), seen.a)
})()

export function edges({ left, seen, facing, heat }: any) {
  const seam: any = (smoothstep as any)(0.075, 0, left).mul((smoothstep as any)(0, 0.012, left))
  const ghost: any = tone(HAZE).mul(heat.mul(0.4).add(0.35)).mul(facing.mul(facing))
  return { seam: tone(SEAM).mul(seam.mul(1.1)), ghost: ghost.mul(seen.select(float(0), float(1))) }
}
