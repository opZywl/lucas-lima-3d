import * as THREE from 'three/webgpu'
import { Fn, cameraPosition, float, mix, normalize, positionLocal, sin, smoothstep, step, varyingProperty, vec2, vec3 } from '../../weather/tsl'
import { facing, turned } from '../../weather/air'
import { shy } from '../../weather/puffy'
import { flatInk, ink, lit } from './ink'
import { Swarm, ageOf, aliveAt, clock, drifted, traits } from './swarm'

const SPIKES = 11
const LAYERS = [1, 0.74, 0.46]
const WIDEST = 0.36

const uneven = (k: number) => {
  const s = Math.sin(k * 127.1 + 3.7) * 43758.5453
  return s - Math.floor(s)
}

const spiky = () => {
  const points: number[] = []
  const index: number[] = []
  LAYERS.forEach((scale, layer) => {
    const start = points.length / 3
    points.push(0, 0, layer)
    for (let k = 0; k < SPIKES * 2; k++) {
      const tip = k % 2 === 0
      const a = ((k + (uneven(k + layer * 40) - 0.5) * 0.5) / (SPIKES * 2)) * Math.PI * 2
      const r = tip ? 0.82 + uneven(k * 3 + 1) * 0.36 : 0.5 + uneven(k * 5 + 2) * 0.1
      points.push(Math.cos(a) * r * scale, Math.sin(a) * r * scale, layer)
    }
    for (let k = 0; k < SPIKES * 2; k++) index.push(start, start + 1 + k, start + 1 + ((k + 1) % (SPIKES * 2)))
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geometry.setIndex(index)
  return geometry
}

export function makePops(count: number) {
  const material = flatInk(THREE.DoubleSide)
  const layer = varyingProperty('float', 'popLayer') as any
  const dye = varyingProperty('vec3', 'popDye') as any
  material.positionNode = (Fn as any)(() => {
    const { form, tint } = traits()
    const age = ageOf(clock.now).toVar()
    const level = (positionLocal as any).z
    const late = age.sub(level.mul(0.07)).max(0)
    const jump = sin(smoothstep(0, 0.42, late).mul(2.05)).mul(1.13)
    const at = drifted(clock.now).toVar()
    const view = (cameraPosition as any).sub(at).toVar()
    const size = form.x.min(view.length().mul(WIDEST)).mul(jump).mul(smoothstep(1, 0.66, age)).mul(aliveAt(age)).toVar()
    const towards = normalize(view)
    const spin = tint.w.mul(6.28).add(age.mul(tint.w.sub(0.5)).mul(0.9))
    layer.assign(level)
    dye.assign(tint.rgb)
    return facing(at.add(towards.mul(form.w.add(level.mul(0.05)))), turned(vec2((positionLocal as any).x, (positionLocal as any).y), spin).mul(size).mul(shy(at, size.mul(0.5), 1, 5)))
  })()
  const yellow = ink('#ffdf2e')
  const white = ink('#fffef6')
  const tone = mix(mix(vec3(dye), yellow, step(0.5, layer)), white, step(1.5, layer))
  material.colorNode = lit(tone, float(1.15))
  return new Swarm('pops', spiky(), material, count)
}
