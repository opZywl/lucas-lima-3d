import { Color } from 'three/webgpu'
import { If as when, cameraPosition as eyePosition, float as scalar, hash as noise, max as highest, min as lowest, mix as mixed, normalWorld, positionView, positionWorld, property, smoothstep as soften, vec2 as pair, vec3 as triple } from 'three/tsl'
import { uShadeHigh } from '../../core/paint.ts'
import { uSunDirection } from '../../core/uniforms.ts'
import { BROW, CHEEKS, EYE, FRECKLE, FUSE, LINES, LOOK, MOUTH, NIGHT, PIXEL, RIM, SCALE, STARS, TAIL } from './signs.ts'

type Sign = (i: number) => any

const [If, cameraPosition, float, hash, max, min, mix, smoothstep, vec2, vec3] = [when, eyePosition, scalar, noise, highest, lowest, mixed, soften, pair, triple] as any[]

const paint = (text: string) => {
  const { r, g, b } = new Color(text)
  return vec3(r, g, b)
}
const dice = (x: any, y: any, z: any = 0): any => hash(x.mul(73).add(y.mul(421)).add(z === 0 ? 0 : z.mul(1187)).add(9000))

export const ownGlow = (property as any)('vec3', 'ownGlow')

export function nightSkin(bare: any, shade: any, sign: Sign, eye: readonly number[]) {
  const deep = paint('#0b0a35')
  const far = paint('#251a7c')
  const cloud = paint('#4a2bb8')
  const line = paint('#86b4ff')
  const star = paint('#e6f1ff')
  const cold = paint('#5a48ff')
  const warm = paint('#86b8ff')
  const gloss = paint('#6d86ff')
  const dim = paint('#1b1d52')
  const ice = paint('#4fd2ff')
  const core = paint('#e4fbff')

  const heaven = (u: any, y: any, z: any, grain: any, signs: any) => {
    const v = z.add(y.mul(0.6)).toVar()
    const wave = u.mul(0.8).add(v.mul(1.2).sin().mul(1.1)).sin().mul(v.mul(0.9).sub(u.mul(0.4)).cos())
    const tone = mix(mix(deep, far, smoothstep(-1.8, 2.4, v)), cloud, smoothstep(0.15, 0.95, wave).mul(0.35)).toVar()
    const shine = float(0).toVar()
    const layer = (size: number, from: number, big: number, sharp: boolean) => {
      const p = vec2(u, v).div(size).toVar()
      const cell = p.floor().toVar()
      const h = dice(cell.x, cell.y).toVar()
      const off = p.sub(cell).sub(vec2(dice(cell.y.add(31), cell.x), dice(cell.x.add(57), cell.y)).mul(0.4).add(0.3)).abs().mul(size).toVar()
      const r = h.mul(0.6).add(0.55).mul(big).toVar()
      const d = sharp ? off.x.sqrt().add(off.y.sqrt()).pow(2).mul(0.62) : off.length()
      const spark = smoothstep(r.add(grain), max(r.sub(grain), 0), d).mul(signs.z.mul(h.mul(3).add(1.5)).add(h.mul(40)).sin().mul(0.45).add(0.55))
      shine.assign(max(shine, spark.mul(h.greaterThan(from).select(1, 0))))
    }
    layer(0.3, 0.42, 0.034, false)
    layer(0.95, 0.5, 0.085, true)
    const chart = vec2(u, z).toVar()
    const near = float(9).toVar()
    for (const [a, b] of LINES) {
      const from = vec2(...STARS[a])
      const wide = [STARS[b][0] - STARS[a][0], STARS[b][1] - STARS[a][1]]
      const way = vec2(wide[0], wide[1])
      const off = chart.sub(from).toVar()
      const t = off.dot(way).div(wide[0] * wide[0] + wide[1] * wide[1]).clamp(0.12, 0.88)
      const gap = off.sub(way.mul(t)).toVar()
      near.assign(min(near, gap.dot(gap)))
    }
    const node = float(9).toVar()
    for (const [a, b] of STARS) {
      const off = chart.sub(vec2(a, b)).abs().toVar()
      node.assign(min(node, off.x.sqrt().add(off.y.sqrt())))
    }
    const thin = max(grain.mul(0.7), 0.016).toVar()
    const drawn = smoothstep(thin.add(grain), thin, near.sqrt()).mul(float(0.016 * 0.55).div(thin))
    const lit = smoothstep(grain.add(0.115), 0.1, node.mul(node).mul(0.6))
    return tone.add(star.mul(max(shine.mul(0.9), lit)).add(line.mul(drawn)).mul(signs.y))
  }

  const iris = (p: any, u: any, glow: any, side: any) => {
    const [cx, cy, cz, ox, oy, oz, size] = eye
    const long = Math.hypot(ox, oz)
    const lat = [oz / long, 0, -ox / long]
    const up = [oy * lat[2], oz * lat[0] - ox * lat[2], -oy * lat[0]]
    const q = vec3(u, p.y, p.z).sub(vec3(cx * SCALE, cy * SCALE, cz * SCALE)).div(size * SCALE).toVar()
    const a = q.dot(vec3(lat[0], lat[1], lat[2])).toVar()
    const b = q.dot(vec3(up[0], up[1], up[2])).toVar()
    const look = side.greaterThan(0).select(sign(EYE / 4), sign(EYE / 4 + 1)).toVar()
    const da = a.sub(look.x).toVar()
    const db = b.sub(look.y).toVar()
    const ia = a.sub(look.x.mul(0.7)).toVar()
    const ib = b.sub(look.y.mul(0.7)).toVar()
    const r = vec2(ia, ib).length().toVar()
    const bend = mix(1.05, 2, smoothstep(0.15, 0.4, look.z))
    const inside = da.abs().div(look.z).max(0.0001).pow(bend).add(db.div(look.w).pow(2)).toVar()
    const rays = ib.atan(ia).mul(16).sin().mul(0.1).mul(smoothstep(0.2, 0.5, r)).add(1)
    const light = paint('#a8f1ff')
    const tone = mix(paint('#0f5fe0'), paint('#27b4ff'), min(smoothstep(0.7, 0.2, r).mul(1.6), 1).mul(rays)).toVar()
    tone.assign(mix(tone, light, smoothstep(0.25, -0.55, ib).mul(0.6)))
    tone.assign(mix(tone, light, smoothstep(1.5, 1, inside).mul(smoothstep(0.9, 1.05, inside)).mul(0.8)))
    tone.assign(mix(tone, light, smoothstep(0.6, 0.66, r).mul(0.9)))
    tone.assign(mix(tone, paint('#0c0e40'), smoothstep(0.71, 0.75, r)))
    tone.assign(mix(tone, paint('#060614'), smoothstep(1.06, 0.94, inside)))
    const turned = a.mul(side)
    const high = smoothstep(0.24, 0.2, vec2(turned.add(0.24), b.sub(0.34)).length()).add(smoothstep(0.12, 0.09, vec2(turned.sub(0.3), b.add(0.3)).length()).mul(0.7)).min(1)
    return mix(tone, vec3(1), high).mul(glow)
  }

  const mouth = (z: any) => {
    let out: any = float(MOUTH[MOUTH.length - 1][1])
    for (let i = MOUTH.length - 2; i >= 0; i--) {
      const [za, ya] = MOUTH[i]
      const [zb, yb] = MOUTH[i + 1]
      out = z.lessThan(zb).select(z.sub(za).div(zb - za).mul(yb - ya).add(ya), out)
    }
    return out
  }

  return () => {
    const kind = bare.w.round().toVar()
    const p = bare.xyz.mul(SCALE).toVar()
    const u = p.x.abs().toVar()
    const side = p.x.greaterThan(0).select(1, -1).toVar()
    const view = cameraPosition.sub(positionWorld).normalize().toVar()
    const n = (normalWorld as any).toVar()
    const edge = n.dot(view).clamp(0, 1).oneMinus().toVar()
    const grain = (positionView as any).length().mul(PIXEL).toVar()
    const look = sign(LOOK / 4).toVar()
    const is = (k: number) => kind.sub(k).abs().lessThan(0.5)
    If(is(7), () => {
      ownGlow.assign(iris(p, u, look.x, side))
    })
      .ElseIf(is(8), () => {
        const fuse = sign(FUSE / 4).toVar()
        const along = p.y.greaterThan(1.9).and(u.greaterThan(0.2)).select(-0.08, p.z.sub(BROW).div(TAIL - BROW)).toVar()
        const lit = max(fuse.z, smoothstep(fuse.x.sub(0.02), fuse.x.add(0.03), along).mul(fuse.w)).toVar()
        const head = along.sub(fuse.x).div(fuse.y).pow(2).negate().exp().mul(fuse.w)
        ownGlow.assign(dim.mul(edge.mul(0.4).add(0.6)).add(ice.mul(lit).mul(1.1)).add(core.mul(head.add(lit.mul(0.3))).mul(0.9)))
      })
      .Else(() => {
        const signs = sign(NIGHT / 4).toVar()
        const rim = sign(RIM / 4).toVar()
        const half = (uSunDirection as any).add(view).normalize()
        const shine = n.dot(half).max(0).toVar()
        const sunny = n.dot(uSunDirection as any).toVar()
        const toward = smoothstep(-0.35, 0.55, sunny).mul(0.7).add(0.3).toVar()
        const wing = is(9).or(is(2)).toVar()
        const glass = is(10).toVar()
        const hem = max(smoothstep(0.05, 0.01, shade).mul(smoothstep(0.45, 0.8, edge)).mul(smoothstep(1.4, 3, u)).mul(0.8), smoothstep(grain.mul(-0.3).add(0.955), 0.985, shade))
        const soft = smoothstep(0.5, 0.86, edge).mul(is(1).select(smoothstep(0.12, 0.62, shade), 1))
        const line_ = is(3).select(max(soft.mul(0.2), smoothstep(0.86, 1, shade).mul(0.5)), wing.select(max(hem.mul(0.75), smoothstep(0.6, 0.98, edge).mul(0.14)), soft)).toVar()
        const gleam = glass.select(smoothstep(0.9, 0.95, shine).mul(0.8), smoothstep(0.8, 0.97, shine).mul(0.075).mul(wing.select(0.45, shade.mul(0.6).add(0.4)))).mul(rim.w)
        const tint = mix(cold, warm, toward).toVar()
        const tone = vec3(0.0042, 0.0038, 0.0105).mul(is(3).select(1.25, glass.select(2, 1)))
          .add(tint.mul(line_).mul(toward).mul(0.62).mul(look.z))
          .add(glass.select(warm, gloss).mul(gleam))
          .add((uShadeHigh as any).mul(smoothstep(0.1, 1, n.y).mul(0.013).mul(rim.w)))
          .toVar()
        If(is(1).or(is(9)), () => {
          const spot = float(0).toVar()
          If(p.z.lessThan(-2.7), () => {
            for (const [sy, sz, r] of CHEEKS) spot.assign(max(spot, smoothstep(grain.add(r), max(float(r).sub(grain), 0), vec2(p.y.sub(sy), p.z.sub(sz)).length()).mul(smoothstep(0.5, 0.6, u)).mul(p.y.lessThan(1.9).select(1.5, 0))))
            spot.addAssign(smoothstep(0.04, 0.012, p.y.sub(mouth(p.z)).abs()).mul(smoothstep(-3.42, -3.56, p.z)).mul(0.5))
          }).ElseIf(p.y.greaterThan(-0.75).and(p.y.lessThan(1.2)), () => {
            const zone = wing.select(smoothstep(0.3, 0.9, shade).mul(0.8), smoothstep(-0.7, -0.1, p.y).mul(smoothstep(5.4, 4.2, p.z)))
            const at = vec3(u, p.y, p.z).div(FRECKLE).toVar()
            const cell = at.floor().toVar()
            const h = dice(cell.x, cell.y, cell.z).toVar()
            const off = at.sub(cell).sub(vec3(dice(cell.y.add(9), cell.z), dice(cell.z.add(5), cell.x), dice(cell.x.add(3), cell.y)).mul(0.5).add(0.25)).mul(FRECKLE)
            const r = h.mul(h).mul(0.03).add(0.012).toVar()
            spot.assign(smoothstep(r.add(grain), max(r.sub(grain), 0), off.length()).mul(zone))
          })
          tone.addAssign(line.mul(spot.mul(signs.w.mul(0.5).add(0.2))))
        })
        const whole = is(2).select(1, signs.x).toVar()
        If(whole.greaterThan(0.001), () => {
          const sky = heaven(u, p.y, p.z, grain, signs)
          tone.assign(mix(tone, sky.mul(smoothstep(-0.6, 0.6, sunny).mul(0.28).add(0.72)).add(tint.mul(line_).mul(0.4)), whole))
        })
        ownGlow.assign(tone)
      })
  }
}
