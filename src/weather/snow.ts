import type * as THREE from 'three/webgpu'
import { Discard, Fn, cameraPosition, cos, float, floor, fract, length, max, mix, normalize, positionLocal, sin, smoothstep, step, texture, uniform, uv, varyingProperty, vec2, vec3, vec4 } from './tsl'
import { uCar, uCarVelocity, uDelta } from '../core/uniforms'
import { aroundEye, cards, moving, now, past, seedOf, smeared, staged, uDrift, uDriftBefore, veil, wake, type Air } from './air'

const COUNT = { low: 900, medium: 2300, high: 4200, ultra: 6400 }

export class Snow {
  readonly mesh: THREE.Mesh
  readonly amount = uniform(1)

  constructor(air: Air, bits: THREE.Texture) {
    const { quality } = air.ctx
    const seed = seedOf()
    const mixed = (k: number) => (fract as any)(seed.x.mul(k).add(seed.y.mul(k * 0.7)).add(seed.z.mul(k * 1.3)))
    const depth = seed.w.mul(97.31).fract()
    const close = step(depth, 0.045)
    const near = step(depth, 0.58)
    const span: any = (mix as any)((mix as any)(vec3(92, 46, 92), vec3(26, 18, 26), near), vec3(9, 7, 9), close)
    const shade = varyingProperty('vec4', 'snowShade') as any
    const soft = varyingProperty('float', 'snowSoft') as any
    const cell = varyingProperty('vec2', 'snowCell') as any

    const path = (time: any, drift: any) => {
      const fall = mixed(31.7).mul(0.75).add(0.7)
      const carried = mixed(47.1).mul(0.45).add(0.75)
      const beat = mixed(13.9).mul(1.1).add(0.6)
      const roam = mixed(71.3).mul(0.42).add(0.12)
      return vec3(
        (drift as any).x.mul(carried).add(sin(time.mul(beat).add(seed.y.mul(41))).mul(roam)),
        time.mul(fall).negate().add(sin(time.mul(beat.mul(1.7)).add(seed.x.mul(29))).mul(0.1)),
        (drift as any).z.mul(carried).add(cos(time.mul(beat.mul(0.83)).add(seed.z.mul(37))).mul(roam))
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
      const size = mix(mix(mixed(5.3).mul(0.07).add(0.062), mixed(5.3).mul(mixed(5.3)).mul(0.03).add(0.0165), near), mixed(5.3).mul(0.03).add(0.045), close)
      return smeared(at, positionLocal, size.mul(step(seed.w, this.amount)), mixed(3.1).mul(6.28).add(now.mul(mixed(9.7).sub(0.5).mul(1.6))), velocity)
    }

    const material = veil(air.ctx, false)
    material.positionNode = moving(
      () => {
        const at = placed('now')
        const before = placed('past')
        const velocity = at.sub(before).div(max(uDelta, 0.001)).toVar()
        const view = (cameraPosition as any).sub(at).toVar()
        const distance = length(view).toVar()
        const towards = view.div(distance).toVar()
        const edge = length(at.sub(cameraPosition).div(span.mul(0.5)))
        const kept = smoothstep(1, 0.72, edge).mul(smoothstep(0.55, 1.6, distance)).mul((air.maps.tunnel as any)(at).oneMinus()).mul(mix(float(1), float(0.3), close))
        const light = air.key(at).mul(air.phase(towards.negate(), 5)).mul(0.26).add(air.ambient(towards.negate()).mul(1.75)).add(air.lamps(at).mul(0.3).min(vec3(0.8)))
        shade.assign(vec4(light, kept))
        soft.assign(close)
        const pick = mixed(19.9).toVar()
        const star = step(0.8, pick).mul(near)
        cell.assign(mix(vec2(floor(fract(pick.mul(7.3)).mul(1.999)).add(star.mul(2)), 0), vec2(2, 3), close))
        return spread(at, velocity)
      },
      () => {
        const before = placed('past')
        return spread(before, placed('now').sub(before).div(max(uDelta, 0.001)))
      }
    )
    material.colorNode = (Fn as any)(() => {
      const look = (texture as any)(bits, cell.add(uv()).div(4)).toVar()
      const alpha = mix(look.r, look.r.mul(look.r).mul(look.r), soft).mul(shade.a).mul(0.95).toVar()
      Discard(alpha.lessThan(0.025))
      return vec4(shade.rgb.mul(look.g.mul(0.5).add(0.72)).mul(alpha), alpha)
    })()
    this.mesh = staged(cards(COUNT[quality.tier], {}, 11), material, 'snow', 8)
  }

  update(weight: number, calm: number) {
    this.amount.value = weight * (0.55 + 0.45 * calm)
    this.mesh.visible = weight > 0.01
  }
}

