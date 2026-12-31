import * as THREE from 'three/webgpu'
import * as tsl from 'three/tsl'
import { uTime } from '../../core/uniforms.ts'
import { airy, carried, tint } from '../dials.ts'
import type { Charms } from './dials.ts'

const { Fn, If, abs, attribute, cameraPosition, cos, cross, exp, float, floor, fract, length, log2, max, mix, normalize, positionWorld, sin, smoothstep, step, texture, varyingProperty, vec2, vec3, vec4 } = tsl as any

const RIBBON = 0
const SEAL = 1
const PUFF = 2
const DREAM = 3
const STAR = 4
const METRES = 4
const HALF = 0.17
const CELL = 0.5
const GOLD = tint('#ffd36a', 1.35)

export function signMap(text: string) {
  const map = new THREE.DataTexture(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)), 128, 128, THREE.RedFormat, THREE.UnsignedByteType)
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

export const inked =
  (signs: THREE.Texture, blur: any, soft: any) =>
  (sign: any, uv: any): any => {
    const cell = vec2(sign.mod(4), floor(sign.div(4)))
    const ink = texture(signs, cell.add(uv.clamp(0.02, 0.98)).div(4)).level(blur).r.toVar()
    return smoothstep(float(0.86).sub(soft), float(0.86).add(soft), ink).add(ink.mul(ink).mul(ink).mul(0.28))
  }

export function runeSkin(charms: Charms, signs: THREE.Texture, span: number) {
  const { material, lit } = airy('griffin runes', false)
  const dye = attribute('dye', 'vec4') as any
  const skin = attribute('skin', 'vec4') as any
  const chart: any = varyingProperty('vec2', 'v_chart')
  const seen: any = varyingProperty('vec3', 'v_seen')
  const kind = floor((attribute('coat', 'vec4') as any).x.mul(5).add(0.5))

  material.positionNode = Fn(() => {
    const eye = cameraPosition as any
    const rest = attribute('position', 'vec4').xyz.mul(span)
    const corner = dye.rg.mul(2).sub(1).toVar()
    const phase = dye.a
    const seed = skin.w
    const { point, way } = carried(charms, skin)
    const p = point(rest).toVar()
    chart.assign(corner)
    seen.assign(vec3(1, 0, dye.b))
    const bill = (at: any, size: any, lean: any = float(0)) => {
      const away = normalize(at.sub(eye)).toVar()
      const right = normalize(cross(away, vec3(0, 1, 0))).toVar()
      const up = cross(right, away).toVar()
      const [c, s] = [cos(lean), sin(lean)]
      p.assign(at.add(right.mul(corner.x.mul(c).sub(corner.y.mul(s)).mul(size))).add(up.mul(corner.x.mul(s).add(corner.y.mul(c)).mul(size))))
    }
    If(kind.lessThan(RIBBON + 0.5), () => {
      chart.assign(vec2(dye.r.mul(METRES), corner.y.mul(HALF)))
    })
      .ElseIf(kind.lessThan(SEAL + 0.5), () => {})
      .ElseIf(kind.lessThan(PUFF + 0.5), () => {
        const age = charms.puff.w.sub(phase.mul(0.45)).toVar()
        const life = seed.mul(0.9).add(1.9)
        const k = age.div(life).clamp(0, 1).toVar()
        const live = step(0, age).mul(step(age, life)).toVar()
        const aim = charms.aim
        const right = normalize(cross(aim, vec3(0, 1, 0))).toVar()
        const up = cross(right, aim).toVar()
        const turn = seed.mul(40).add(phase.mul(6.283)).toVar()
        const wide = phase.sqrt().mul(0.62)
        const out = normalize(aim.add(right.mul(cos(turn).mul(wide))).add(up.mul(sin(turn).mul(wide)))).toVar()
        const run = exp(age.mul(-2.3)).oneMinus().mul(seed.mul(4.2).add(2.8))
        const at = charms.puff.xyz.add(out.mul(run)).add(vec3(0, age.mul(age).mul(0.24), 0)).toVar()
        bill(at, mix(float(0.1), seed.mul(0.2).add(0.3), smoothstep(0, 0.3, k)).mul(live), sin(uTime.mul(1.3).add(seed.mul(20))).mul(0.4))
        seen.assign(vec3(smoothstep(1, 0.45, k).mul(exp(age.mul(-4)).mul(1.3).add(0.9)), k, dye.b))
      })
      .ElseIf(kind.lessThan(DREAM + 0.5), () => {
        const k = fract(uTime.mul(0.13).add(phase)).toVar()
        const sway = uTime.mul(0.9).add(seed.mul(30))
        const at = point(vec3(0, 5.4, -1.9)).add(vec3(sin(sway).mul(0.34).mul(k), k.mul(2.5).add(0.25), cos(sway.mul(0.83)).mul(0.3).mul(k))).toVar()
        const swell = sin(k.mul(3.1416)).toVar()
        bill(at, k.mul(0.16).add(0.13).mul(step(0.01, charms.dream)), sin(sway.mul(1.1)).mul(0.3))
        seen.assign(vec3(swell.mul(charms.dream), k, dye.b))
      })
      .ElseIf(kind.lessThan(STAR + 0.5), () => {
        bill(p.toVar(), max(float(0.62), length(p.sub(eye)).mul(0.011)))
      })
      .Else(() => {
        const at = p.toVar()
        const away = eye.sub(at).toVar()
        const far = length(away).toVar()
        const look = way(attribute('normal', 'vec4').xyz).dot(away.div(far))
        const shut = mix(charms.lids.y, charms.lids.x, step(0, rest.x))
        bill(at, max(float(0.36), far.mul(0.0125)))
        seen.assign(vec3(smoothstep(-0.05, 0.45, look).mul(smoothstep(0.85, 0.2, shut)).mul(smoothstep(6, 34, far).mul(0.85).add(0.15)), 0, 0))
      })
    return p
  })() as any

  material.colorNode = Fn(() => {
    const tone = vec3(0).toVar()
    const far = length((positionWorld as any).sub(cameraPosition)).toVar()
    const blur = log2(far.div(13)).max(0).toVar()
    const soft = smoothstep(4, 60, far).mul(0.14).add(0.035).toVar()
    const written = inked(signs, blur, soft)
    const flare = (at: any, thin: number) => {
      const [x, y] = [abs(at.x), abs(at.y)]
      return exp(x.mul(-thin)).mul(y.oneMinus().max(0).pow(2.4)).add(exp(y.mul(-thin)).mul(x.oneMinus().max(0).pow(2.4)))
    }
    If(kind.lessThan(RIBBON + 0.5), () => {
      const since = charms.wave.sub(dye.a).toVar()
      const on = smoothstep(0, 0.1, since).mul(charms.glow).toVar()
      const front = exp(since.sub(0.03).mul(12).pow2().negate()).mul(charms.glow)
      const breath = sin(uTime.mul(1.5).sub(dye.a.mul(9)).add(dye.b.mul(5))).mul(0.2).add(0.8)
      const q = chart.x.div(CELL).toVar()
      const id = floor(q)
      const x = fract(q).sub(0.5).mul(CELL).toVar()
      const y = chart.y
      const h = fract(sin(id.mul(12.9898).add(dye.b.mul(78.233))).mul(43758.5453)).toVar()
      const sign = step(h, 0.4).toVar()
      const star = step(0.4, h).mul(step(h, 0.86))
      const wide = max(float(0.0105), far.mul(0.0008)).toVar()
      const line = exp(y.div(wide).pow2().negate()).add(exp(abs(y).mul(-26)).mul(0.16)).mul(float(0.0105).div(wide).max(0).pow(0.35)).mul(smoothstep(0.12, 0.17, abs(x)).max(sign.oneMinus()))
      const spark = flare(vec2(x, y).div(h.mul(0.06).add(0.12)), 15).mul(1.5).mul(star)
      const glyph = written(floor(h.mul(34.9)), vec2(x, y).div(0.32).add(0.5)).mul(sign).mul(step(abs(x), 0.16))
      tone.assign(mix(GOLD, tint('#fff3d0', 1.6), front.min(1)).mul(line.add(spark).add(glyph)).mul(on.mul(breath).add(front.mul(1.4))).mul(smoothstep(HALF, 0.13, abs(y))))
    })
      .ElseIf(kind.lessThan(SEAL + 0.5), () => {
        const run = sin(uTime.mul(0.85).sub(dye.a.mul(8))).mul(0.5).add(0.5)
        const power = run.mul(run).mul(run).mul(0.75).add(0.28).add(charms.glow.mul(0.8))
        tone.assign(GOLD.mul(written(floor(seen.z.mul(15).add(0.5)), chart.mul(0.5).add(0.5))).mul(power))
      })
      .ElseIf(kind.lessThan(DREAM + 0.5), () => {
        const cool = mix(GOLD.mul(1.15), tint('#7fe9ff', 1.2), smoothstep(0.35, 1, seen.y))
        const lilac = mix(tint('#cdb8ff', 1.1), tint('#8fe6ff', 1.1), seen.y)
        tone.assign(mix(cool, lilac, step(PUFF + 0.5, kind)).mul(written(floor(seen.z.mul(15).add(0.5)), chart.mul(0.5).add(0.5))).mul(seen.x))
      })
      .ElseIf(kind.lessThan(STAR + 0.5), () => {
        const beat = sin(uTime.mul(1.9)).mul(0.12).mul(charms.lively).add(0.92)
        const r = length(chart)
        tone.assign(tint('#fff0c0', 1.2).mul(flare(chart, 17).add(exp(r.mul(r).mul(-9)).mul(0.5)).mul(beat)).mul(smoothstep(1, 0.8, r)))
      })
      .Else(() => {
        const r = length(chart).toVar()
        const gap = float(1).sub(chart.y.mul(2.6).pow2()).max(0).mul(0.09)
        const slit = smoothstep(-0.03, 0.05, abs(chart.x).sub(gap))
        tone.assign(mix(tint('#ff8a1c', 1.1), tint('#ffd98a', 1.4), exp(r.mul(-7))).mul(exp(r.mul(r).mul(-11)).add(exp(r.mul(-5)).mul(0.22))).mul(slit).mul(smoothstep(1, 0.7, r)).mul(seen.x))
      })
    return lit(tone.toVar())
  })() as any
  return material
}
