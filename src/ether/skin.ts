import * as THREE from 'three/webgpu'
import * as tsl from 'three/tsl'
import { uShadeHigh, uShadeLow } from '../core/paint.ts'
import { uOrbDirection, uSunColor, uTime } from '../core/uniforms.ts'
import { carried, tint, type Dials } from './dials.ts'

const { Fn, abs, atan, attribute, cameraPosition, cameraProjectionMatrix, float, floor, fract, length, max, mix, normalize, screenSize, sin, smoothstep, step, texture, varyingProperty, vec2, vec3, vec4 } = tsl as any

const DOWN = vec3(0, -1, 0)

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

const varied = () => ({
  facing: varyingProperty('vec3', 'v_facing') as any,
  seat: varyingProperty('vec3', 'v_seat') as any,
  spot: varyingProperty('vec3', 'v_spot') as any
})

const place = (dials: Dials, span: number) => {
  const { facing, seat, spot } = varied()
  return Fn(() => {
    const coat = attribute('coat', 'vec4').toVar()
    const rest = attribute('position', 'vec4').xyz.mul(span).toVar()
    const n = attribute('normal', 'vec4').xyz.toVar()
    const skin = attribute('skin', 'vec4')
    const { point, way } = carried(dials, skin)
    const loose = coat.y.mul(coat.y).toVar()
    const p = point(rest.add(n.mul(coat.z.mul(dials.swell)))).toVar()
    const sway = uTime.mul(1.25).add(rest.y.mul(0.42)).add(skin.w.mul(6.283))
    p.addAssign(DOWN.sub(way(DOWN)).mul(loose.mul(2.1)))
    p.addAssign(vec3(sin(sway), sin(sway.mul(0.71)).mul(0.3), sin(sway.mul(0.83).add(1.4))).mul(loose.mul(0.42)).sub(dials.drift.mul(loose.mul(0.1))))
    facing.assign(normalize(way(n)))
    seat.assign(rest)
    spot.assign(p)
    return p
  })() as any
}

function dressed(dials: Dials, noise: THREE.Texture, plain: boolean) {
  const { facing, seat, spot } = varied()
  const dye = attribute('dye', 'vec4') as any
  const coat = attribute('coat', 'vec4') as any
  return Fn(() => {
    const out = spot.sub(cameraPosition).toVar()
    const far = length(out).toVar()
    const ray = out.div(far).toVar()
    const n = normalize(facing).toVar()
    const edge = ray.dot(n).abs().oneMinus().toVar()
    const orb = uOrbDirection as any
    const moonward = n.dot(orb).toVar()
    const tall = smoothstep(1, 21, seat.y).toVar()
    const up = n.y.mul(0.5).add(0.5).toVar()

    const chart = vec2(ray.x.add(ray.y.mul(0.37)), ray.z.sub(ray.y.mul(0.61))).toVar()
    const broad = texture(noise, chart.mul(0.62).add(vec2(uTime.mul(0.0019), uTime.mul(-0.0012)))).r.toVar()
    const fine = plain ? broad : texture(noise, chart.mul(1.7).add(vec2(broad.mul(0.22), uTime.mul(0.0026)))).g.toVar()
    const cloud = broad.mul(0.62).add(fine.mul(0.38)).toVar()
    const night = mix(tint('#24509c'), tint('#141c5c'), tall).mul(up.mul(0.5).add(0.62)).toVar()
    night.addAssign(mix(tint('#2f46c4'), tint('#8a4fe0'), smoothstep(0.4, 0.75, fine)).mul(smoothstep(0.42, 0.72, cloud)).mul(0.62))
    night.addAssign(tint('#ff9fd0').mul(smoothstep(0.66, 0.84, cloud)).mul(0.34))
    if (!plain) {
      const grain = float(2.3).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y)).toVar()
      const near = normalize(spot.sub(dials.heart).add(ray.mul(16))).toVar()
      const few = specks(near, 9, 0.0085, grain.mul(far).div(20), 31, 0.42)
      const many = specks(ray, 34, 0.0011, grain, 7, 0.3).add(specks(ray, 61, 0.0007, grain.mul(0.8), 19, 0.36).mul(0.6))
      night.addAssign(tint('#fff0cc').mul(few.mul(1.7)).add(tint('#cfe2ff').mul(many.mul(1.15))))
    }
    const rim = smoothstep(0.42, 0.98, edge).toVar()
    const cream = tint('#ffe9bd').mul(rim.mul(rim)).mul(smoothstep(-0.55, 0.7, moonward).mul(1.15).add(0.12))
    const halo = mix(tint('#3f7dff'), tint('#8f6bff'), tall).mul(edge.max(0).pow(2.2)).mul(0.42)
    night.addAssign(cream.add(halo))
    night.addAssign(tint('#ffe9bd').mul(smoothstep(0.25, 1, moonward)).mul(0.1))

    const tone = dye.rgb.mul(dye.rgb).toVar()
    const lit = smoothstep(-0.06, 0.5, moonward)
    const shade = mix(uShadeLow as any, uShadeHigh as any, up.mul(up))
    const solid = tone.mul(shade.mul(0.95).add((uSunColor as any).mul(lit).mul(0.3))).add(tone.mul(dye.a).mul(dials.shine.mul(1.5))).add(cream.mul(0.4)).toVar()

    const eye = dye.rg.mul(2).sub(1).toVar()
    const [across, high] = [eye.x, eye.y]
    const bend = across.mul(across).toVar()
    const under = bend.mul(0.62).sub(0.66).sub(across.mul(0.08)).toVar()
    const over = mix(bend.mul(-0.66).add(0.62).add(across.mul(0.02)), under.add(0.06), dials.blink).toVar()
    const wide = length(eye).toVar()
    const middle = eye.sub(vec2(0.03, -0.03)).toVar()
    const rays = sin(atan(middle.y, middle.x).mul(17)).mul(0.09).add(0.95)
    const iris = mix(tint('#ffb52e', 1.5), tint('#a8431a', 0.8), smoothstep(-0.6, 0.45, high)).mul(rays).mul(smoothstep(0.86, 0.72, length(middle)).mul(0.65).add(0.35))
    const well = mix(tint('#06081f'), tint('#4a36b8', 0.9), smoothstep(0.1, -0.5, high))
    const spark = (x: number, y: number, r: number) => smoothstep(r, r * 0.6, length(eye.sub(vec2(x, y))))
    const ball = mix(mix(iris, well, smoothstep(1.06, 0.94, length(middle.div(vec2(0.6, 0.54))))), tint('#0c0d33'), smoothstep(0.78, 0.86, length(middle)))
      .mul(smoothstep(0, 0.34, over.sub(high)).mul(0.6).add(0.4))
      .add(tint('#fff7e2', 1.7).mul(spark(-0.17, 0.25, 0.18).add(spark(0.2, -0.27, 0.085)).min(1)))
    const open = smoothstep(-0.03, 0.03, over.sub(high)).mul(smoothstep(-0.03, 0.03, high.sub(under)))
    const lash = smoothstep(0.075, 0.015, high.sub(over).sub(0.02).abs().sub(smoothstep(0.4, -0.9, across).mul(0.05))).mul(smoothstep(1.04, 0.95, wide))
    const fold = smoothstep(0.05, 0.01, high.sub(under).add(0.02).abs()).mul(smoothstep(0.98, 0.85, wide))
    const look = mix(night, ball, open).add(tint('#ffe9bd').mul(lash.mul(0.75).add(fold.mul(0.25))))

    const kind = coat.x
    return vec4(mix(mix(solid, look, step(0.25, kind)), night, step(0.75, kind)), 1)
  })() as any
}

export function starSkin(dials: Dials, noise: THREE.Texture, span: number, glass = false) {
  const material = new THREE.MeshBasicNodeMaterial()
  material.name = glass ? 'mirror aetherion' : 'aetherion'
  material.positionNode = place(dials, span)
  material.colorNode = dressed(dials, noise, glass)
  return material
}
