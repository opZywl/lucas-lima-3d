import { Color } from 'three/webgpu'
import { If as when, cameraPosition as eyePosition, float as scalar, max as highest, min as lowest, mix as mixed, normalWorld, positionView, positionWorld, property, smoothstep as soften, vec2 as pair, vec3 as triple } from 'three/tsl'
import { uSunColor, uSunDirection } from '../../core/uniforms.ts'
import { EYE, FUSE, LOOK, NIGHT, PIXEL, RIM, SCALE, VEINS, WRIST, almond } from './signs.ts'

type Sign = (i: number) => any

const [If, cameraPosition, float, max, min, mix, smoothstep, vec2, vec3] = [when, eyePosition, scalar, highest, lowest, mixed, soften, pair, triple] as any[]

const paint = (text: string) => {
  const { r, g, b } = new Color(text)
  return vec3(r, g, b)
}

const ELBOW = [4.65, -0.45]
const SKULL = -8

export const ownGlow = (property as any)('vec3', 'ownGlow')
export const ownShade = (property as any)('float', 'ownShade')

export function nightSkin(bare: any, shade: any, sign: Sign, eye: readonly number[]) {
  const coal = vec3(0.0068, 0.0072, 0.0104)
  const smoke = vec3(0.005, 0.0034, 0.0076)
  const cold = paint('#8fb2e8')
  const haze = paint('#5a6fc0')
  const wine = paint('#4a1640')
  const ember = paint('#8f2f5c')
  const lit = paint('#8fd8ff')
  const core = paint('#f0fbff')
  const bone = paint('#a39c90')
  const root = paint('#2b1a2c')
  const ivory = paint('#d9d6cc')
  const gum = paint('#1c0a1c')
  const [cx, cy, cz, ox, oy, oz, size] = eye.map((v, i) => (i < 3 || i === 6 ? v * SCALE : v))
  const { aside, long, tall } = almond(ox, oy, oz)
  const pointed = (way: readonly number[]) => vec3(way[0], way[1], way[2])
  const hues = (look: any) => [mix(paint('#6fdcff'), paint('#b25cff'), look.w), mix(paint('#f4fdff'), paint('#fbeaff'), look.w)]

  const iris = (p: any, u: any, side: any, look: any, swell: any) => {
    const remote = swell.mul(3).min(1).toVar()
    const q = vec3(u, p.y, p.z).sub(vec3(cx, cy, cz)).div(size).toVar()
    const a = q.dot(pointed(aside)).toVar()
    const aim = side.greaterThan(0).select(sign(EYE / 4), sign(EYE / 4 + 1)).toVar()
    const slit = a.sub(aim.x).abs().div(aim.z).add(q.y.sub(aim.y).div(aim.w).pow2()).toVar()
    const middle = smoothstep(1.05, 0.1, a.abs().div(0.74)).toVar()
    const pupil = smoothstep(1.15, 0.8, slit).mul(smoothstep(2.2, 1.3, look.x)).mul(remote.oneMinus())
    const deep = mix(paint('#0a4fd8'), paint('#4a10d8'), look.w)
    const [hue, hot] = hues(look)
    const tone = mix(mix(deep, hue, smoothstep(0, 0.55, middle)), hot, max(max(smoothstep(0.35, 1, middle).mul(0.8), smoothstep(2.6, 1.1, slit)), remote.mul(0.8)))
    return mix(tone.mul(middle.mul(0.35).add(0.85)), vec3(0.003), pupil).mul(look.x).mul(1.15)
  }

  const stare = (p: any, u: any, open: any, look: any, swell: any, base: any, glow: any) => {
    const off = vec3(u, p.y, p.z).sub(vec3(cx, cy, cz)).toVar()
    const remote = swell.mul(3).min(1).toVar()
    const along = off.dot(pointed(long)).toVar()
    const outer = along.min(0).toVar()
    const rise = off.dot(pointed(tall)).sub(outer.mul(outer).mul(0.3))
    const round = rise.abs().div(swell.mul(0.075).add(0.095)).add(along.div(along.greaterThan(0).select(swell.mul(0.03).add(0.26), swell.mul(0.24).add(0.28))).pow2()).toVar()
    const close = smoothstep(1.05, 0.6, off.dot(vec3(ox, oy, oz)).sub(size).abs()).toVar()
    const gloom = smoothstep(5.5, 1.4, round).mul(close).mul(remote.mul(0.4).add(0.25)).oneMinus().toVar()
    const [hue, hot] = hues(look)
    const halo = smoothstep(2.9, 0.8, round).toVar()
    const flame = hue.mul(halo.mul(halo)).mul(remote.mul(0.13).add(0.055)).add(mix(hue, hot, smoothstep(1.1, 0.5, round)).mul(smoothstep(1.2, 0.75, round)).mul(remote).mul(0.85))
    base.mulAssign(gloom)
    glow.assign(glow.mul(gloom).add(flame.mul(close).mul(look.x).mul(smoothstep(0.25, 0.85, open))))
  }

  const pebble = (p: any, f: any, grain: any) => {
    const a = p.x.mul(f).cos().toVar()
    const b = p.y.mul(f).cos().toVar()
    const c = p.z.mul(f).mul(0.72).cos().toVar()
    return a.mul(b).add(b.mul(c)).add(c.mul(a)).add(0.12).abs().smoothstep(0.4, 0.05).mul(smoothstep(0.42, 0.14, grain.mul(f))).mul(0.34).oneMinus()
  }

  const veined = (u: any, z: any, grain: any) => {
    const off = vec2(u, z).sub(shade.greaterThan(0).and(u.lessThan(max(z.add(2.85), 0).mul(-0.1).add(9.1))).select(vec2(ELBOW[0], ELBOW[1]), vec2(WRIST[0], WRIST[2]))).toVar()
    const r = off.length().toVar()
    const turn = off.y.atan(off.x).add(r.mul(0.8).add(off.x.mul(0.4)).sin().mul(0.05)).toVar()
    const line = (k: number, wide: number, more: any) => smoothstep(grain.add(wide), wide * 0.25, turn.mul(k).add(more).sin().abs().mul(r).div(k))
    return max(line(5.5, 0.075, 0.6).mul(smoothstep(9.5, 3, r)), line(13, 0.045, r.mul(0.24)).mul(0.6).mul(smoothstep(1.2, 3, r)).mul(smoothstep(11, 6, r))).mul(smoothstep(0.5, 1.4, r))
  }

  const run = (u: any, z: any) => {
    const at = vec2(u.add(z.mul(9).add(u.mul(5)).sin().mul(0.045)), z.add(u.mul(11).sin().mul(0.045))).toVar()
    const near = float(81).toVar()
    for (const line of VEINS) for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i]
      const way = [line[i + 1][0] - ax, line[i + 1][1] - az]
      const off = at.sub(vec2(ax, az)).toVar()
      const gap = off.sub(vec2(way[0], way[1]).mul(off.dot(vec2(way[0], way[1])).div(way[0] ** 2 + way[1] ** 2).clamp(0, 1))).toVar()
      near.assign(min(near, gap.dot(gap)))
    }
    return near.sqrt()
  }

  const crack = (p: any, u: any, grain: any) => {
    const wave = u.mul(2.1).add(p.z.mul(1.7).sin()).cos().add(p.y.mul(2.6).add(p.z.mul(1.1).add(u).sin()).cos()).add(p.z.mul(1.9).add(p.y).cos())
    return smoothstep(grain.mul(1.6).add(0.075), 0, wave.add(0.35).abs())
  }

  return (base: any) => {
    const kind = bare.w.round().toVar()
    const p = bare.xyz.mul(SCALE).toVar()
    const u = p.x.abs().toVar()
    const side = p.x.greaterThan(0).select(1, -1).toVar()
    const look = sign(LOOK / 4).toVar()
    const is = (k: number) => kind.sub(k).abs().lessThan(0.5)
    const sun = (uSunColor as any).dot(vec3(0.14)).toVar()
    ownShade.assign(1)
    If(is(7), () => {
      base.assign(vec3(0.0004))
      ownGlow.assign(iris(p, u, side, look, sign(RIM / 4).y))
    }).Else(() => {
      const signs = sign(NIGHT / 4).toVar()
      const view = cameraPosition.sub(positionWorld).normalize().toVar()
      const n = (normalWorld as any).toVar()
      const edge = n.dot(view).clamp(0, 1).oneMinus().toVar()
      const grain = (positionView as any).length().mul(PIXEL).toVar()
      const sunny = n.dot(uSunDirection as any).toVar()
      const shine = n.dot((uSunDirection as any).add(view).normalize()).max(0).toVar()
      const sky = smoothstep(-0.5, 0.8, n.y).toVar()
      const toward = max(smoothstep(-0.3, 0.55, sunny).mul(0.78).add(0.22).mul(min(sun.mul(0.35).add(0.65), 1.1)), sky.mul(0.9)).toVar()
      const span = sign(RIM / 4).toVar()
      const far = span.x
      const glow = vec3(0).toVar()
      If(is(5).or(is(4)).or(is(6)), () => {
        base.assign(is(5).select(mix(root, bone, smoothstep(0.25, 0.85, shade)).mul(0.8), is(6).select(gum, vec3(0.0006))))
        glow.assign(core.mul(is(5).select(smoothstep(0.93, 0.99, shine).mul(0.3), is(6).select(smoothstep(0.8, 0.97, shine).mul(0.16), 0))))
        glow.addAssign(is(5).select(ivory.mul(smoothstep(0.2, 0.85, shade)).mul(signs.w.mul(0.16).add(0.02)), lit.mul(signs.y.mul(0.5).add(signs.w.mul(0.03)))))
      })
        .ElseIf(is(2).or(is(9)), () => {
          const belly = shade.div(0.7).min(1).toVar()
          const hem = smoothstep(0.76, 1, shade).toVar()
          const vein = veined(u, p.z, grain).mul(smoothstep(0.05, 0.3, belly)).toVar()
          If(is(9), () => {
            base.assign(coal.mul(vein.mul(0.45).add(0.42)).mul(belly.mul(0.45).add(0.55)))
            glow.assign(cold.mul(smoothstep(0.8, 1, edge).mul(0.035).add(hem.mul(hem).mul(smoothstep(grain.negate().add(0.965), 0.99, shade)).mul(0.13)).add(vein.mul(0.018))).mul(toward).mul(look.z))
          }).Else(() => {
            const through = smoothstep(0.1, -0.75, sunny).mul(min(sun, 1.15)).toVar()
            const thick = vein.mul(-0.62).add(1).mul(smoothstep(0, 0.45, belly).mul(0.7).add(0.3)).toVar()
            base.assign(mix(smoke, wine, hem.mul(0.05)).mul(thick))
            glow.assign(wine.mul(through.mul(belly.mul(0.55).add(0.3))).add(ember.mul(through).mul(hem.mul(0.35).add(belly.mul(0.1)))).mul(thick))
          })
        })
        .Else(() => {
          const glass = is(10).toVar()
          const slate = is(8).toVar()
          const lid = is(3).select(0.4, 1).toVar()
          const ridge = shade.mul(2).sub(1).max(0).toVar()
          const ao = shade.mul(2).min(1).toVar()
          If(glass.not(), () => {
            ao.mulAssign(pebble(p, mix(13, 25, smoothstep(SKULL, SKULL - 1.2, p.z)), grain))
          })
          ownShade.assign(ao)
          const front = max(smoothstep(0.6, -2.6, p.z), smoothstep(1.9, 2.7, u).mul(smoothstep(-0.2, 0.7, p.y))).mul(0.5).add(0.5).toVar()
          const brim = smoothstep(far.mul(-0.14).add(0.56), 0.95, edge).mul(toward).mul(ao.mul(0.65).add(0.35)).mul(front).mul(glass.select(0.52, 0.4)).mul(smoothstep(2.35, 1.75, p.y).mul(smoothstep(SKULL - 0.4, SKULL - 1.1, p.z)).mul(-0.75).add(1))
          const crest = glass.select(ridge.mul(0.45), ridge).mul(max(smoothstep(-0.15, 0.7, n.y.mul(0.25).add(sunny)), sky.mul(0.75))).mul(front).mul(0.17)
          const wet = glass.select(smoothstep(0.9, 0.985, shine).mul(0.42).add(smoothstep(0.62, 0.95, shine).mul(0.03)), smoothstep(0.8, 0.98, shine).mul(0.026))
          base.assign(coal.mul(slate.select(1.9, glass.select(0.9, 1))).mul(ao.mul(0.6).add(0.4)).mul(ao).mul(lid))
          If(glass, () => {
            base.addAssign(bone.mul(ridge.mul(ridge).mul(0.03)))
          })
          glow.assign(cold.mul(brim.add(crest)).mul(look.z).mul(lid).add(glass.select(core, haze).mul(wet).mul(ao).mul(min(sun, 1))))
          If(p.z.lessThan(SKULL), () => {
            stare(p, u, side.greaterThan(0).select(span.z, span.w), look, span.y, base, glow)
          })
          If(slate, () => {
            const fuse = sign(FUSE / 4).toVar()
            const along = p.z.add(8.3).div(20.3).toVar()
            const seam = smoothstep(0.42, 0.14, shade).toVar()
            const wave = smoothstep(fuse.x.sub(0.03), fuse.x.add(0.05), along).mul(fuse.w).toVar()
            const head = along.sub(fuse.x).div(fuse.y).pow2().negate().exp().mul(fuse.w)
            glow.addAssign(lit.mul(max(fuse.z, wave)).mul(seam.mul(0.9).add(0.02)).add(core.mul(head).mul(seam.mul(0.8).add(0.12))))
          })
        })
      If(signs.y.greaterThan(0.001).or(signs.x.greaterThan(0.001)), () => {
        const strong = max(signs.y, signs.x).toVar()
        const flick = signs.z.mul(23).add(p.z.mul(1.3)).sin().mul(0.18).add(0.82)
        const line = float(0).toVar()
        const halo = float(0).toVar()
        If(is(2).or(is(9)).or(is(1).and(u.greaterThan(0.7))), () => {
          const away = run(u, p.z).toVar()
          line.assign(smoothstep(grain.add(0.05), 0, away))
          halo.assign(smoothstep(0.6, 0, away).mul(0.16))
        })
        If(is(1).or(is(8)), () => {
          line.assign(max(line, crack(p, u, grain).mul(smoothstep(0.35, 1, signs.y).mul(0.5).add(signs.x)).mul(smoothstep(9.5, 4.5, p.z.abs()))))
        })
        base.mulAssign(signs.x.oneMinus())
        glow.assign(mix(glow, vec3(0), signs.x).add(core.mul(line).add(lit.mul(halo)).mul(strong).mul(flick)))
      })
      ownGlow.assign(glow)
    })
  }
}
