import * as THREE from 'three/webgpu'
import * as tsl from 'three/tsl'
import { uShadeHigh, uShadeLow } from '../core/paint.ts'
import { uOrbDirection, uSunColor, uTime } from '../core/uniforms.ts'
import { carried, tint, type Dials } from './dials.ts'
import { starry } from './night.ts'

const { Fn, atan, attribute, cameraPosition, length, mix, normalize, sin, smoothstep, step, varyingProperty, vec2, vec3, vec4 } = tsl as any

const DOWN = vec3(0, -1, 0)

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

    const night = starry({ noise, ray, tall, up, spot, far, heart: dials.heart, plain }).toVar()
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
