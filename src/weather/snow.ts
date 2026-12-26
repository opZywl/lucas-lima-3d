import type * as THREE from 'three/webgpu'
import { Discard, Fn, cameraPosition, clamp, cos, floor, fract, length, max, mix, mod, positionLocal, sin, smoothstep, step, texture, uv, varyingProperty, vec2, vec3, vec4 } from './tsl'
import { shared, uCar, uCarVelocity, uDelta } from '../core/uniforms'
import { aroundEye, cards, moving, now, past, seedOf, smeared, staged, uDrift, uDriftBefore, uSteady, veil, wake, type Air } from './air'
import { GRID, SHAPE } from './shapes'
import { roofed } from './shelter'
import { shoved } from './shove'

const NEAREST = 0.0062
const COUNT = { low: 620, medium: 1500, high: 2300, ultra: 3200 }

export class Snow {
  readonly mesh: THREE.Mesh
  readonly amount = shared(1)

  constructor(air: Air, shapes: THREE.Texture) {
    const { quality } = air.ctx
    const seed = seedOf()
    const mixed = (k: number) => (fract as any)(seed.x.mul(k).add(seed.y.mul(k * 0.7)).add(seed.z.mul(k * 1.3)))
    const near = step(seed.w.mul(97.31).fract(), 0.42)
    const span: any = (mix as any)(vec3(96, 46, 96), vec3(28, 19, 28), near)
    const shade = varyingProperty('vec3', 'snowShade') as any
    const cell = varyingProperty('vec2', 'snowCell') as any

    const path = (time: any, drift: any) => {
      const fall = mixed(31.7).mul(0.7).add(0.9)
      const carried = mixed(47.1).mul(0.45).add(0.75)
      const beat = mixed(13.9).mul(1.1).add(0.7)
      const roam = mixed(71.3).mul(0.5).add(0.24)
      return vec3(
        (drift as any).x.mul(carried).add(sin(time.mul(beat).add(seed.y.mul(41))).mul(roam)),
        time.mul(fall).negate().add(sin(time.mul(beat.mul(1.7)).add(seed.x.mul(29))).mul(0.14)),
        (drift as any).z.mul(carried).add(cos(time.mul(beat.mul(0.83)).add(seed.z.mul(37))).mul(roam))
      )
    }
    const placed = (when: 'now' | 'past') => {
      const first = path(now, uDrift).toVar()
      const at = aroundEye(seed.xyz, span, first).toVar()
      if (when === 'past') at.addAssign(path(past, uDriftBefore).sub(first))
      const recent = when === 'now'
      const car = recent ? uCar : (uCar as any).sub((uCarVelocity as any).mul(uDelta))
      return at.add((wake as any)(at, car, uCarVelocity)).add(shoved(at, recent ? now : past).mul(1.8)).toVar()
    }
    const spread = (at: any, velocity: any, kept: any) => {
      const size = mix(mixed(5.3).mul(0.08).add(0.085), mixed(5.3).mul(0.034).add(0.034), near).min(length(at.sub(cameraPosition)).mul(NEAREST))
      return smeared(at, positionLocal, size.mul(step(seed.w, this.amount)).mul(kept), mixed(3.1).mul(6.28).add(now.mul(mixed(9.7).sub(0.5).mul(2.6))), velocity)
    }
    const keptAt = (at: any) => {
      const away = at.sub(cameraPosition)
      return smoothstep(1, 0.76, length(away.div(span.mul(0.5)))).mul(smoothstep(1.6, 5, length(away))).mul((air.maps.tunnel as any)(at).oneMinus()).mul(roofed(at).oneMinus())
    }

    const material = veil(air.ctx, false)
    material.positionNode = moving(
      () => {
        const at = placed('now')
        const velocity = at.sub(placed('past')).div(max(uDelta, 0.001)).toVar()
        const light = air.key(at).mul(0.32).add(air.ambient().mul(1.5)).add(air.lamps(at).mul(0.3).min(vec3(0.8))).toVar()
        shade.assign(max(light, vec3(0.6, 0.72, 0.95).mul(uSteady)))
        const kind = mix(SHAPE.dot, SHAPE.flake, step(0.66, mixed(19.9)).mul(near)).toVar()
        cell.assign(vec2((mod as any)(kind, GRID), floor(kind.div(GRID))))
        return spread(at, velocity, keptAt(at))
      },
      () => {
        const before = placed('past')
        return spread(before, placed('now').sub(before).div(max(uDelta, 0.001)), keptAt(before))
      }
    )
    material.colorNode = (Fn as any)(() => {
      const field = (texture as any)(shapes, cell.add(0.5).floor().add(clamp(uv(), 0.02, 0.98)).div(GRID)).r.toVar()
      Discard(field.lessThan(0.44))
      const alpha = smoothstep(0.44, 0.54, field)
      return vec4(shade.mul(alpha), alpha)
    })()
    this.mesh = staged(cards(COUNT[quality.tier], {}, 11), material, 'snow', 8)
  }

  update(weight: number, calm: number) {
    this.amount.value = weight * (0.55 + 0.45 * calm)
    this.mesh.visible = weight > 0.01
  }
}
