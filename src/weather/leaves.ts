import * as THREE from 'three/webgpu'
import { Discard, Fn, abs, cameraPosition, clamp, cos, cross, faceDirection, float, floor, fract, length, mix, mod, normalize, positionLocal, sin, smoothstep, step, texture, transformNormalToView, uv, varyingProperty, vec2, vec3, vec4 } from './tsl'
import { uCar, uCarVelocity, uDelta, uWeights } from '../core/uniforms'
import { cards, moving, mystic, now, past, seedOf, staged, uDrift, uDriftBefore, wake, type Air } from './air'
import { tone } from './kits'
import { GRID, SHAPE } from './shapes'
import { shoved } from './shove'

const COUNT = { low: 24, medium: 60, high: 96, ultra: 130 }
const RED = [tone('#ff6a2b'), tone('#ffb32b'), tone('#f0453a'), tone('#ffdc58')]
const GREEN = [tone('#5fd64a'), tone('#a8e84f'), tone('#ffd758'), tone('#ff9ccb')]
const DUSK = [tone('#ffd05e'), tone('#c86ae0'), tone('#ffb84a'), tone('#7fa8ff')]
const PINK = [tone('#ff9ccd'), tone('#ffd0e8'), tone('#ff77b4'), tone('#ffe6f3')]

const pick = (list: [number, number, number][], at: any) => {
  const [a, b, c, d] = list.map((entry) => vec3(...entry))
  return mix(mix(mix(a, b, step(0.28, at)), c, step(0.56, at)), d, step(0.8, at))
}

export class Leaves {
  readonly mesh: THREE.Mesh

  constructor(air: Air, shapes: THREE.Texture) {
    const seed = seedOf()
    const mixed = (k: number) => (fract as any)(seed.x.mul(k).add(seed.y.mul(k * 0.7)).add(seed.z.mul(k * 1.3)))
    const weights = uWeights as any
    const side = varyingProperty('vec3', 'leafSide') as any
    const dye = varyingProperty('vec3', 'leafDye') as any
    const cell = varyingProperty('vec2', 'leafCell') as any
    const span = float(46)
    const life = mixed(12.7).mul(5).add(7)
    const luck = mixed(77.7)
    const high = weights.w
    const coast = weights.z.mul(0.5)
    const hub = weights.x.mul(0.75)
    const spell = mystic().mul(0.7)

    const flow = (time: any, drift: any) => {
      const beat = mixed(23.1).mul(0.9).add(0.9)
      return vec2((drift as any).x.mul(mixed(8.1).mul(0.5).add(1)).add(sin(time.mul(beat).add(seed.x.mul(43))).mul(1.1)), (drift as any).z.mul(mixed(8.1).mul(0.5).add(1)).add(cos(time.mul(beat.mul(0.8)).add(seed.y.mul(47))).mul(1.1)))
    }
    const phase = (time: any) => fract(time.div(life).add(seed.y))
    const climb = (turn: any, time: any) => {
      const fall = smoothstep(0, 0.8, turn).oneMinus()
      const top = mixed(5.9).mul(6).add(2.6)
      return fall.mul(top).add(abs(sin(time.mul(2.3).add(seed.z.mul(20)))).mul(0.55).mul(smoothstep(0, 0.16, fall))).add(0.05)
    }
    const placed = (time: any) => {
      const recent = time === now
      const first = flow(now, uDrift).toVar()
      const eye = (cameraPosition as any).xz
      const flat = (mod as any)(seed.xz.mul(span).add(first).sub(eye).add(span.mul(0.5)), span).sub(span.mul(0.5)).add(eye).toVar()
      if (!recent) flat.addAssign(flow(past, uDriftBefore).sub(first))
      const at = vec3(flat.x, air.heightAt(flat).add(climb(phase(time), time)), flat.y).toVar()
      const car = recent ? uCar : (uCar as any).sub((uCarVelocity as any).mul(uDelta))
      return at.add((wake as any)(at, car, uCarVelocity).mul(1.8)).add(shoved(at, time).mul(2.6)).toVar()
    }
    const frameOf = (time: any) => {
      const flying = smoothstep(0.84, 0.7, phase(time)).toVar()
      const spin = time.mul(mixed(3.7).mul(2.2).add(1.4)).add(seed.x.mul(60)).toVar()
      const tilt = sin(time.mul(mixed(6.1).mul(2).add(2.2)).add(seed.z.mul(40))).mul(1.2).mul(flying).add(mixed(2.3).sub(0.5).mul(0.24)).toVar()
      const roll = cos(time.mul(mixed(7.3).mul(1.7).add(1.8)).add(seed.y.mul(50))).mul(1.1).mul(flying).toVar()
      const heading = mix(seed.x.mul(17), spin, flying).toVar()
      const ahead = normalize(vec3(cos(heading).mul(cos(tilt)), sin(tilt), sin(heading).mul(cos(tilt)))).toVar()
      const flatSide = normalize(vec3(sin(heading).negate(), 0, cos(heading))).toVar()
      const up = cross(flatSide, ahead).toVar()
      const across = normalize(flatSide.mul(cos(roll)).add(up.mul(sin(roll)))).toVar()
      return { ahead, across, normal: normalize(cross(across, ahead)) }
    }
    const spread = (at: any, time: any, keep: boolean) => {
      const { ahead, across, normal } = frameOf(time)
      const turn = phase(time).toVar()
      const flat = length(at.xz.sub((cameraPosition as any).xz))
      const kept = smoothstep(23, 17, flat).mul(smoothstep(1.1, 2.6, length(at.sub(cameraPosition)))).mul(smoothstep(0, 0.06, turn)).mul(smoothstep(1, 0.93, turn)).mul((air.maps.tunnel as any)(at).oneMinus())
      const size = mixed(9.1).mul(0.055).add(0.095).mul(step(seed.w, clamp(high.add(coast).add(hub).add(spell), 0, 1))).mul(kept)
      const cup = positionLocal.x.mul(positionLocal.x).add(positionLocal.y.mul(positionLocal.y)).mul(size).mul(0.2)
      if (keep) {
        const total = high.add(coast).add(hub).max(0.001)
        const isHub = step(luck, hub.div(total)).toVar()
        const isCoast = step(luck, hub.add(coast).div(total)).sub(isHub).toVar()
        const shade = mixed(29.3).toVar()
        const isSpell = step(mixed(53.9), spell.div(total.add(spell))).toVar()
        dye.assign(mix(mix(mix(pick(RED, shade), pick(GREEN, shade), isCoast), pick(PINK, shade), isHub), pick(DUSK, shade), isSpell))
        const kind = mix(mix(float(SHAPE.leaf), mix(float(SHAPE.leaf), float(SHAPE.petal), step(0.8, shade)), isCoast), float(SHAPE.petal), isHub).toVar()
        cell.assign(vec2((mod as any)(kind, GRID), floor(kind.div(GRID))))
        side.assign(normal)
      }
      return at.add(across.mul(positionLocal.x.mul(size))).add(ahead.mul(positionLocal.y.mul(size))).add(normal.mul(cup))
    }

    const material: any = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide })
    material.positionNode = moving(() => spread(placed(now), now, true), () => spread(placed(past), past, false))
    material.colorNode = (Fn as any)(() => {
      const field = (texture as any)(shapes, cell.floor().add(clamp(uv(), 0.02, 0.98)).div(GRID)).r.toVar()
      Discard(field.lessThan(0.5))
      const vein = smoothstep(0.05, 0.03, abs(uv().x.sub(0.5))).mul(0.16)
      return vec4(dye.mul(smoothstep(0.55, 0.66, field).mul(0.2).add(0.8)).mul(vein.oneMinus()), 1)
    })()
    material.normalNode = transformNormalToView(side).normalize().mul(faceDirection)
    material.emissiveNode = dye.mul(0.14)
    this.mesh = staged(cards(COUNT[air.ctx.quality.tier], {}, 31), material, 'leaves', 0)
    this.mesh.receiveShadow = true
  }

  update(weight: number) {
    this.mesh.visible = weight > 0.02
  }
}
