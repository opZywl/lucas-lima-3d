import type * as THREE from 'three/webgpu'
import { Discard, Fn, abs, cameraPosition, clamp, cos, cross, dot, float, floor, fract, length, max, mix, mod, normalize, positionLocal, sin, smoothstep, step, texture, uv, varyingProperty, vec2, vec3, vec4 } from './tsl'
import { uCar, uCarVelocity, uDelta, uSunDirection, uWeights } from '../core/uniforms'
import { cards, moving, now, past, seedOf, staged, uDrift, uDriftBefore, veil, wake, type Air } from './air'

const COUNT = { low: 26, medium: 64, high: 120, ultra: 170 }

export class Leaves {
  readonly mesh: THREE.Mesh

  constructor(air: Air, atlas: THREE.Texture) {
    const seed = seedOf()
    const mixed = (k: number) => (fract as any)(seed.x.mul(k).add(seed.y.mul(k * 0.7)).add(seed.z.mul(k * 1.3)))
    const weights = uWeights as any
    const side = varyingProperty('vec3', 'leafSide') as any
    const light = varyingProperty('vec3', 'leafLight') as any
    const glow = varyingProperty('vec3', 'leafThrough') as any
    const look = varyingProperty('vec4', 'leafLook') as any
    const span = float(46)
    const life = mixed(12.7).mul(7).add(9)

    const flow = (time: any, drift: any) => {
      const beat = mixed(23.1).mul(0.8).add(0.7)
      return vec2((drift as any).x.mul(mixed(8.1).mul(0.5).add(0.8)).add(sin(time.mul(beat).add(seed.x.mul(43))).mul(0.9)), (drift as any).z.mul(mixed(8.1).mul(0.5).add(0.8)).add(cos(time.mul(beat.mul(0.8)).add(seed.y.mul(47))).mul(0.9)))
    }
    const phase = (time: any) => fract(time.div(life).add(seed.y))
    const climb = (turn: any, time: any) => {
      const fall = smoothstep(0, 0.78, turn).oneMinus()
      const top = mixed(5.9).mul(6).add(2.2)
      return fall.mul(top).add(abs(sin(time.mul(1.9).add(seed.z.mul(20)))).mul(0.35).mul(smoothstep(0, 0.16, fall))).add(0.035)
    }
    const placed = (when: 'now' | 'past') => {
      const first = flow(now, uDrift).toVar()
      const eye = (cameraPosition as any).xz
      const flat = (mod as any)(seed.xz.mul(span).add(first).sub(eye).add(span.mul(0.5)), span).sub(span.mul(0.5)).add(eye).toVar()
      if (when === 'past') flat.addAssign(flow(past, uDriftBefore).sub(first))
      const time = when === 'now' ? now : past
      const at = vec3(flat.x, air.heightAt(flat).add(climb(phase(time), time)), flat.y).toVar()
      const car = when === 'now' ? uCar : (uCar as any).sub((uCarVelocity as any).mul(uDelta))
      return at.add((wake as any)(at, car, uCarVelocity).mul(1.5)).toVar()
    }
    const frameOf = (time: any) => {
      const flying = smoothstep(0.82, 0.66, phase(time)).toVar()
      const spin = time.mul(mixed(3.7).mul(2.4).add(1.1)).add(seed.x.mul(60)).toVar()
      const tilt = sin(time.mul(mixed(6.1).mul(2).add(1.6)).add(seed.z.mul(40))).mul(1.1).mul(flying).add(mixed(2.3).sub(0.5).mul(0.24)).toVar()
      const roll = cos(time.mul(mixed(7.3).mul(1.7).add(1.3)).add(seed.y.mul(50))).mul(0.95).mul(flying).toVar()
      const heading = mix(seed.x.mul(17), spin, flying).toVar()
      const ahead = normalize(vec3(cos(heading).mul(cos(tilt)), sin(tilt), sin(heading).mul(cos(tilt)))).toVar()
      const flatSide = normalize(vec3(sin(heading).negate(), 0, cos(heading))).toVar()
      const up = cross(flatSide, ahead).toVar()
      const across = normalize(flatSide.mul(cos(roll)).add(up.mul(sin(roll)))).toVar()
      return { ahead, across, normal: normalize(cross(across, ahead)) }
    }
    const spread = (at: any, time: any) => {
      const { ahead, across, normal } = frameOf(time)
      const size = mixed(9.1).mul(0.045).add(0.055).mul(step(seed.w, weights.w.add(weights.z.mul(0.4)).add(weights.y.mul(0.05))))
      const cup = positionLocal.x.mul(positionLocal.x).add(positionLocal.y.mul(positionLocal.y)).mul(size).mul(0.16)
      side.assign(normal)
      return at.add(across.mul(positionLocal.x.mul(size))).add(ahead.mul(positionLocal.y.mul(size))).add(normal.mul(cup))
    }

    const material = veil(air.ctx, false)
    material.positionNode = moving(
      () => {
        const at = placed('now')
        const flat = at.xz.sub((cameraPosition as any).xz)
        const kept = smoothstep(23, 17, length(flat)).mul(smoothstep(1.1, 2.4, length(at.sub(cameraPosition))))
        const turn = phase(now).toVar()
        const kinds = step(mixed(77.7), weights.z.div(max(weights.z.add(weights.w), 0.001))).toVar()
        const pick = mixed(29.3)
        const highland = floor(pick.mul(4.999))
        const coast = step(0.84, pick).add(step(0.55, pick)).toVar()
        look.assign(vec4(mix(highland, mix(mix(float(7), float(6), step(0.5, coast)), float(5), step(1.5, coast)), kinds), kept.mul(smoothstep(0, 0.05, turn)).mul(smoothstep(1, 0.93, turn)), mixed(53.1), 0))
        light.assign(air.key(at).div(Math.PI))
        glow.assign(air.ambient().mul(0.95).add(air.lamps(at).mul(0.25)))
        return spread(at, now)
      },
      () => spread(placed('past'), past)
    )
    material.colorNode = (Fn as any)(() => {
      const kind = look.x.add(0.5).floor().toVar()
      const cell = vec2(mod(kind, 4), floor(kind.div(4)))
      const leaf = (texture as any)(atlas, cell.add(uv().mul(0.97).add(0.015)).div(vec2(4, 2))).toVar()
      const alpha = leaf.a.mul(look.y).toVar()
      Discard(alpha.lessThan(0.35))
      const normal = normalize(side).toVar()
      const facing = dot(normal, uSunDirection).toVar()
      const front = abs(facing)
      const tint = mix(vec3(0.82, 0.86, 0.6), vec3(1.12, 0.98, 0.9), look.z)
      const albedo = leaf.rgb.mul(tint).toVar()
      const through = albedo.mul(albedo).mul(1.7).mul(clamp(front.mul(0.8).add(0.15), 0, 1))
      const shaded = light.mul(albedo.mul(front.mul(0.75).add(0.1)).add(through)).add(glow.mul(albedo).mul(normal.y.abs().mul(0.3).add(0.7)))
      return vec4(shaded, 1)
    })()
    this.mesh = staged(cards(COUNT[air.ctx.quality.tier], {}, 31), material, 'leaves', 3)
  }

  update(weight: number) {
    this.mesh.visible = weight > 0.02
  }
}
