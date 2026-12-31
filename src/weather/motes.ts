import * as THREE from 'three/webgpu'
import { Discard, Fn, cameraPosition, clamp, cos, float, floor, fract, length, mix, mod, positionLocal, sin, smoothstep, step, texture, uv, varyingProperty, vec2, vec3, vec4 } from './tsl'
import { uCar, uCarVelocity, uDelta, uWeights } from '../core/uniforms'
import { aroundEye, cards, moving, mystic, now, past, seedOf, staged, turned, uDrift, uDriftBefore, uSteady, viewRight, viewUp, wake, type Air } from './air'
import { tone } from './kits'
import { GRID, SHAPE } from './shapes'
import { shoved } from './shove'

const COUNT = { low: 30, medium: 64, high: 96, ultra: 130 }
const HUB = [tone('#ffd9f4'), tone('#c9b6ff'), tone('#fff3c4')]
const HIGH = [tone('#fff0a0'), tone('#ffd36a'), tone('#ffffff')]
const SPELL = [tone('#ffe08a'), tone('#8ff0dc'), tone('#cfa8ff')]

const three = (list: [number, number, number][], at: any) => mix(mix(vec3(...list[0]), vec3(...list[1]), step(0.4, at)), vec3(...list[2]), step(0.72, at))

export class Motes {
  readonly mesh: THREE.Mesh

  constructor(air: Air, shapes: THREE.Texture) {
    const seed = seedOf()
    const mixed = (k: number) => (fract as any)(seed.x.mul(k).add(seed.y.mul(k * 0.7)).add(seed.z.mul(k * 1.3)))
    const dye = varyingProperty('vec3', 'moteDye') as any
    const cell = varyingProperty('vec2', 'moteCell') as any
    const weights = uWeights as any
    const span: any = vec3(38, 13, 38)
    const path = (time: any, drift: any) => {
      const beat = mixed(23.1).mul(0.4).add(0.24)
      const roam = mixed(37.7).mul(0.9).add(0.5)
      return vec3(
        (drift as any).x.mul(0.35).add(sin(time.mul(beat).add(seed.y.mul(43))).mul(roam)),
        time.mul(mixed(4.7).mul(0.18).add(0.06)).add(sin(time.mul(beat.mul(1.3)).add(seed.x.mul(31))).mul(roam.mul(0.5))),
        (drift as any).z.mul(0.35).add(cos(time.mul(beat.mul(0.87)).add(seed.z.mul(47))).mul(roam))
      )
    }
    const stand = (time: any, keep: boolean) => {
      const recent = time === now
      const first = path(now, uDrift).toVar()
      const at = aroundEye(seed.xyz, span, first).toVar()
      if (!recent) at.addAssign(path(past, uDriftBefore).sub(first))
      const car = recent ? uCar : (uCar as any).sub((uCarVelocity as any).mul(uDelta))
      at.addAssign((wake as any)(at, car, uCarVelocity).add(shoved(at, time).mul(2)))
      const away = at.sub(cameraPosition).toVar()
      const beat = fract(time.mul(mixed(3.3).mul(0.16).add(0.16)).add(seed.y)).toVar()
      const breathe = smoothstep(0, 0.18, beat).mul(smoothstep(1, 0.62, beat)).mul(sin(beat.mul(25)).mul(0.14).add(1))
      const kept = smoothstep(1, 0.72, length(away.div(span.mul(0.5)))).mul(smoothstep(1.4, 3.4, length(away))).mul((air.maps.tunnel as any)(at).oneMinus())
      const spell = mystic()
      const amount = weights.x.add(weights.w.mul(0.7)).add(spell)
      const size = mixed(5.3).mul(0.034).add(0.026).mul(kept).mul(breathe).mul(step(seed.w, amount))
      if (keep) {
        const share = weights.x.div(amount.sub(spell).max(0.001))
        const shade = mixed(29.3).toVar()
        dye.assign(mix(mix(three(HIGH, shade), three(HUB, shade), step(mixed(77.7), share)), three(SPELL, shade), step(mixed(61.3), spell.div(amount.max(0.001)))))
        const kind = mix(float(SHAPE.dot), float(SHAPE.spark), step(0.5, mixed(19.9))).toVar()
        cell.assign(vec2((mod as any)(kind, GRID), floor(kind.div(GRID))))
      }
      const offset = turned(positionLocal, time.mul(mixed(9.7).sub(0.5)).mul(1.6)).mul(size)
      return at.add(viewRight().mul(offset.x)).add(viewUp().mul(offset.y))
    }
    const material: any = new THREE.NodeMaterial()
    material.lights = false
    material.fog = false
    material.positionNode = moving(() => stand(now, true), () => stand(past, false))
    material.colorNode = (Fn as any)(() => {
      const field = (texture as any)(shapes, cell.add(0.5).floor().add(clamp(uv(), 0.02, 0.98)).div(GRID)).r.toVar()
      Discard(field.lessThan(0.5))
      return vec4(dye.mul(1.5).mul(uSteady), 1)
    })()
    this.mesh = staged(cards(COUNT[air.ctx.quality.tier], {}, 23), material, 'motes', 0)
  }

  update(weight: number) {
    this.mesh.visible = weight > 0.03
  }
}
