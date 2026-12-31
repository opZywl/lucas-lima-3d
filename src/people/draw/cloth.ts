import { Fn, If, abs, atan, cos, float, floor, fract, length, max, mix, sin, smoothstep, vec2 } from 'three/tsl'

export const paintCloth = (Fn as any)(([cloth, body, trim, blur]: any[]) => {
  const { x: u, y: v, z: region, w: kind } = cloth
  const share = float(0).toVar()
  const front = abs(u.sub(0.5))
  const chest = region.lessThan(1.5)
  const cover = (d: any, edge: any) => smoothstep(edge, edge.negate(), d)
  const is = (n: number) => abs(kind.sub(n)).lessThan(0.5)
  const near = blur.x.add(blur.y)
  If(is(1), () => {
    share.assign(cover(abs(fract(v.mul(12)).sub(0.5)).sub(0.23), blur.y.mul(12)))
  }).ElseIf(is(2), () => {
    share.assign(chest.select(cover(abs(v.sub(0.87)).sub(0.052), blur.y), cover(abs(v.sub(0.285)).sub(0.034), blur.y)))
  }).ElseIf(is(3), () => {
    const a = cover(abs(fract(v.mul(9)).sub(0.5)).sub(0.2), blur.y.mul(9))
    const b = cover(abs(fract(u.mul(chest.select(float(11), float(5)))).sub(0.5)).sub(0.2), blur.x.mul(11))
    share.assign(a.add(b).mul(0.5))
  }).ElseIf(is(4), () => {
    const row = floor(v.mul(12))
    const dot = vec2(fract(u.mul(14).add(fract(row.mul(0.5)))).sub(0.5).mul(0.95), fract(v.mul(12)).sub(0.5))
    share.assign(cover(length(dot).sub(0.27), near.mul(9)))
  }).ElseIf(is(5), () => {
    share.assign(cover(front.sub(v.sub(0.79).mul(0.36)), blur.x).mul(chest.select(float(1), float(0))))
  }).ElseIf(is(6), () => {
    share.assign(cover(max(front.sub(0.175), v.sub(0.985)), near).mul(chest.select(float(1), float(0))))
  }).ElseIf(is(7), () => {
    const level = chest.select(float(0.875), float(0.29))
    const wave = abs(fract(u.mul(chest.select(float(10), float(5)))).sub(0.5)).mul(0.075)
    share.assign(max(cover(abs(v.sub(level).sub(wave).add(0.02)).sub(0.014), blur.y), cover(abs(abs(v.sub(level)).sub(0.066)).sub(0.009), blur.y)))
  }).ElseIf(is(8), () => {
    share.assign(chest.select(float(0), float(1)))
  }).ElseIf(is(9), () => {
    const p = vec2(front.mul(1.12), v.sub(0.895))
    const petals = cos(atan(p.y, p.x).mul(5).add(1.57)).mul(0.013).add(0.056)
    share.assign(cover(length(p).sub(petals), near).mul(chest.select(float(1), float(0))))
  }).ElseIf(is(10), () => {
    share.assign(cover(front.sub(0.0115), blur.x).mul(chest.select(float(1), float(0))))
  }).ElseIf(is(11), () => {
    const row = floor(v.mul(6.2))
    const p = vec2(fract(u.mul(7).add(fract(row.mul(0.5))).add(chest.select(float(0), float(0.3)))).sub(0.5), fract(v.mul(6.2)).sub(0.5))
    const petals = cos(atan(p.y, p.x).mul(5).add(row)).mul(0.09).add(0.245)
    share.assign(cover(length(p).sub(petals), near.mul(5)).mul(smoothstep(0.05, 0.09, length(p))))
  }).ElseIf(is(12), () => {
    const row = floor(v.mul(5.2))
    const p = vec2(fract(u.mul(chest.select(float(7), float(3))).add(fract(row.mul(0.5)))).sub(0.5), fract(v.mul(5.2)).sub(0.5))
    const turn = abs(fract(atan(p.x, p.y).div(1.25664).add(0.5)).sub(0.5)).mul(1.25664)
    const star = length(p).mul(cos(turn).add(sin(turn).mul(1.04)))
    share.assign(cover(star.sub(0.25), near.mul(5)))
  })
  return mix(body, trim, share)
})
