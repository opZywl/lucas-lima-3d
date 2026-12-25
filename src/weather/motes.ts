import type * as THREE from 'three/webgpu'
import { Discard, Fn, abs, cameraPosition, cos, float, fract, length, max, mix, positionLocal, pow, sin, smoothstep, step, texture, uv, varyingProperty, vec2, vec3, vec4 } from './tsl'
import { uCar, uCarVelocity, uDelta, uWeights } from '../core/uniforms'
import { aroundEye, cards, moving, now, past, seedOf, smeared, staged, uCalm, uDrift, uDriftBefore, veil, wake, type Air } from './air'

const COUNT = { low: 260, medium: 700, high: 1300, ultra: 1900 }

export class Motes {
  readonly mesh: THREE.Mesh

  constructor(air: Air, bits: THREE.Texture) {
    const seed = seedOf()
    const mixed = (k: number) => (fract as any)(seed.x.mul(k).add(seed.y.mul(k * 0.7)).add(seed.z.mul(k * 1.3)))
    const tone = varyingProperty('vec4', 'moteTone') as any
    const weights = uWeights as any
    const kindOf = () => {
      const hub = step(seed.w, weights.x).toVar()
      const cold = step(seed.w, weights.x.add(weights.y)).sub(hub).toVar()
      const beach = step(seed.w, weights.x.add(weights.y).add(weights.z)).sub(hub).sub(cold).toVar()
      const high = float(1).sub(hub).sub(cold).sub(beach).toVar()
      return { hub, cold, beach, high }
    }
    const near = step(mixed(61.7), 0.6)
    const span: any = (mix as any)(vec3(58, 22, 58), vec3(20, 11, 20), near)
    const path = (time: any, drift: any) => {
      const beat = mixed(23.1).mul(0.35).add(0.16)
      const roam = mixed(37.7).mul(0.9).add(0.3)
      const { hub, beach } = kindOf()
      const lift = mix(mix(float(-0.05), float(0.02), beach), float(0.11), hub).mul(mixed(4.7).add(0.5))
      const carried = mix(mix(float(0.5), float(0.95), beach), float(0.18), hub).mul(mixed(8.9).mul(0.6).add(0.7))
      return vec3(
        (drift as any).x.mul(carried).add(sin(time.mul(beat).add(seed.y.mul(43))).mul(roam)),
        time.mul(lift).add(sin(time.mul(beat.mul(1.3)).add(seed.x.mul(31))).mul(roam.mul(0.55))),
        (drift as any).z.mul(carried).add(cos(time.mul(beat.mul(0.87)).add(seed.z.mul(47))).mul(roam))
      )
    }
    const placed = (when: 'now' | 'past') => {
      const first = path(now, uDrift).toVar()
      const at = aroundEye(seed.xyz, span, first).toVar()
      if (when === 'past') at.addAssign(path(past, uDriftBefore).sub(first))
      const car = when === 'now' ? uCar : (uCar as any).sub((uCarVelocity as any).mul(uDelta))
      return at.add((wake as any)(at, car, uCarVelocity)).toVar()
    }
    const spread = (at: any, velocity: any) => {
      const { hub, cold, beach, high } = kindOf()
      const girth = mixed(5.3).mul(mixed(5.3)).toVar()
      const size = hub.mul(girth.mul(0.022).add(0.009)).add(cold.mul(0.007)).add(beach.mul(girth.mul(0.012).add(0.007))).add(high.mul(girth.mul(0.022).add(0.009)))
      return smeared(at, positionLocal, size.mul(mix(float(1.7), float(1), near)), float(0), velocity)
    }

    const material = veil(air.ctx, false)
    material.positionNode = moving(
      () => {
        const at = placed('now')
        const velocity = at.sub(placed('past')).div(max(uDelta, 0.001)).toVar()
        const { hub, cold, beach, high } = kindOf()
        const view = (cameraPosition as any).sub(at).toVar()
        const distance = length(view).toVar()
        const towards = view.div(distance).toVar()
        const edge = length(at.sub(cameraPosition).div(span.mul(0.5)))
        const kept = smoothstep(1, 0.7, edge).mul(smoothstep(0.7, 2.2, distance)).mul((air.maps.tunnel as any)(at).mul(0.8).oneMinus())
        const key = air.key(at).toVar()
        const lamps = air.lamps(at).toVar()
        const breathe = sin(now.mul(mixed(3.3).mul(0.5).add(0.3)).add(seed.y.mul(80))).mul(0.5).add(0.5)
        const flash = pow(abs(sin(now.mul(mixed(2.9).mul(2.2).add(1.1)).add(seed.x.mul(90)))), 18)
        const gleam = mix(float(0.35), flash.mul(3.2).add(0.12), uCalm)
        const pollen = key.mul(air.phase(towards.negate(), 5)).mul(0.17).mul(vec3(1.15, 0.95, 0.55)).add(air.ambient().mul(vec3(0.7, 0.62, 0.36)))
        const dust = key.mul(air.phase(towards.negate(), 7)).mul(0.12).mul(gleam).add(air.ambient().mul(0.35))
        const white = vec3(0.92, 0.95, 1).mul(breathe.mul(0.75).add(0.1)).mul(0.62)
        const ice = key.mul(air.phase(towards.negate(), 8)).mul(gleam).mul(0.5)
        const light = white.mul(hub).add(ice.mul(cold)).add(dust.mul(beach)).add(pollen.mul(high)).add(lamps.mul(0.35))
        tone.assign(vec4(light, kept.mul(hub.mul(breathe.mul(0.8).add(0.2)).add(cold).add(beach.mul(gleam.min(1))).add(high.mul(0.85)))))
        return spread(at, velocity)
      },
      () => {
        const before = placed('past')
        return spread(before, placed('now').sub(before).div(max(uDelta, 0.001)))
      }
    )
    material.colorNode = (Fn as any)(() => {
      const look = (texture as any)(bits, vec2(2, 3).add(uv()).div(4)).toVar()
      const alpha = look.r.mul(tone.a).toVar()
      Discard(alpha.lessThan(0.02))
      return vec4(tone.rgb.mul(look.g.mul(1.6).add(0.55)).mul(alpha), alpha.mul(0.35))
    })()
    this.mesh = staged(cards(COUNT[air.ctx.quality.tier], {}, 23), material, 'motes', 7)
  }

  update(weight: number) {
    this.mesh.visible = weight > 0.01
  }
}
