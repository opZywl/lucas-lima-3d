import type * as THREE from 'three/webgpu'
import { Fn, cameraPosition, cos, float, fract, length, mix, mod, positionLocal, sin, smoothstep, step, texture, uv, varyingProperty, vec2, vec3, vec4 } from './tsl'
import { uTime, uWeights } from '../core/uniforms'
import { cards, seedOf, spaced, staged, uDrift, veil, type Air } from './air'
import { flatPose, sixWay, type Sheet } from './sixway'

const COUNT = { low: 0, medium: 20, high: 38, ultra: 54 }

export class Mist {
  readonly mesh: THREE.Mesh

  constructor(air: Air, sheet: Sheet, noise: THREE.Texture) {
    const seed = seedOf()
    const mixed = (k: number) => (fract as any)(seed.x.mul(k).add(seed.y.mul(k * 0.7)).add(seed.z.mul(k * 1.3)))
    const weights = uWeights as any
    const right = varyingProperty('vec3', 'mistRight') as any
    const up = varyingProperty('vec3', 'mistUp') as any
    const towards = varyingProperty('vec3', 'mistTowards') as any
    const look = varyingProperty('vec4', 'mistLook') as any
    const span = float(150)

    const material = veil(air.ctx)
    material.positionNode = (Fn as any)(() => {
      const eye = (cameraPosition as any).xz
      const drift = (uDrift as any).xz.mul(mixed(3.1).mul(0.3).add(0.35))
      const flat = (mod as any)(seed.xz.mul(span).add(drift).sub(eye).add(span.mul(0.5)), span).sub(span.mul(0.5)).add(eye).toVar()
      const size = mixed(5.7).mul(9).add(9).toVar()
      const ground = air.heightAt(flat).toVar()
      const damp = smoothstep(26, 3, ground.sub(air.heightAt(flat.add(vec2(14, 0)))).abs())
      const at = vec3(flat.x, ground.add(size.mul(0.16)).add(mixed(8.3).mul(1.6)).add(sin((uTime as any).mul(0.13).add(seed.y.mul(30))).mul(0.5)), flat.y).toVar()
      const pose = flatPose(at, cameraPosition)
      const away = length(at.sub(cameraPosition)).toVar()
      const rim = smoothstep(75, 54, length(flat.sub(eye)))
      const near = smoothstep(size.mul(0.55), size.mul(1.7), away)
      const strength = weights.w.mul(0.62).add(weights.y.mul(0.34)).add(weights.x.mul(0.2))
      const wave = sin((uTime as any).mul(0.09).add(seed.x.mul(70))).mul(0.3).add(0.7)
      const flip = step(0.5, mixed(17.1)).mul(2).sub(1)
      right.assign(pose.right.mul(flip))
      up.assign(pose.up)
      towards.assign(pose.towards)
      look.assign(vec4(mixed(23.7).mul(3.999).floor().add(6), rim.mul(near).mul(strength).mul(wave).mul(damp).mul(mixed(9.9).mul(0.5).add(0.5)), mixed(31.3), air.sun(at)))
      const lean = cos((uTime as any).mul(0.07).add(seed.z.mul(50))).mul(0.12)
      return at.add(pose.right.mul(positionLocal.x.mul(size).mul(flip))).add(vec3(0, 1, 0).mul(positionLocal.y.mul(size).mul(0.42).add(positionLocal.x.mul(size).mul(lean).mul(0.2))))
    })()
    material.colorNode = (Fn as any)(() => {
      const kind = look.x.add(0.5).floor().toVar()
      const cell = vec2((mod as any)(kind, sheet.columns), kind.div(sheet.columns).floor())
      const stir = (texture as any)(noise, uv().mul(vec2(0.4, 0.2)).add(look.z).add((uTime as any).mul(0.006))).rg.sub(0.5)
      const puff = sixWay(air, sheet, cell, uv().add(stir.mul(vec2(0.05, 0.08))), { right, up, towards }, look.w)
      const alpha = puff.alpha.mul(look.y).mul(spaced(3.2)).toVar()
      const haze = mix(puff.light, air.skyline(towards.negate()), 0.35)
      return vec4(haze.mul(alpha), alpha)
    })()
    this.mesh = staged(cards(COUNT[air.ctx.quality.tier], {}, 41), material, 'mist', 1)
  }

  update(weight: number) {
    this.mesh.visible = weight > 0.03
  }
}

