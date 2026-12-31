import * as THREE from 'three/webgpu'
import * as tsl from 'three/tsl'
import { uTime } from '../../core/uniforms.ts'
import { airy, tint, type Dials } from '../dials.ts'
import { AIR, arcAlong, arcHigh, CENTRE } from './leap.ts'
import { LEVEL } from './plan.ts'

const { Fn, abs, attribute, cameraPosition, cross, exp, floor, fract, length, max, mix, normalize, sign, sin, smoothstep, step, texture, varyingProperty, vec2, vec3 } = tsl as any

const STEPS = 84
export const FROM = -0.92
const TO = AIR + 0.86
const LOWER = 6.2
const HALF = 3.7
const LATE = 0.5
export const ARCH_LIFE = 15
const MELT = 8.5
const TONES = ['#ff86c0', '#ffb86a', '#fff0a8', '#74ffc2', '#58ccff', '#8d76ff']

const spot = (t: number): [number, number] => [arcAlong(t), CENTRE[1] - LOWER + arcHigh(t)]

export function archGeometry() {
  const place: number[] = []
  const flow: number[] = []
  const index: number[] = []
  let far = 0
  let [ax, ay] = spot(FROM)
  for (let i = 0; i <= STEPS; i++) {
    const t = FROM + ((TO - FROM) * i) / STEPS
    const [x, y] = spot(t)
    far += Math.hypot(x - ax, y - ay)
    ;[ax, ay] = [x, y]
    const [bx, by] = spot(t + 0.01)
    const long = Math.hypot(bx - x, by - y)
    for (const side of [-1, 1]) {
      place.push(x, y, side)
      flow.push(t, far, (bx - x) / long, (by - y) / long)
    }
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(place), 3))
  geometry.setAttribute('flow', new THREE.BufferAttribute(new Float32Array(flow), 4))
  geometry.setIndex(index)
  return geometry
}

export function archLight({ arch, flight, lively }: Dials, noise: THREE.Texture, glass = false) {
  const at = attribute('position', 'vec3') as any
  const flow = attribute('flow', 'vec4') as any
  const over = varyingProperty('float', 'v_over') as any
  const { material, lit } = airy('rainbow', glass)
  material.positionNode = Fn(() => {
    const ahead = vec3(arch.z.negate(), 0, arch.w.negate()).toVar()
    const melt = smoothstep(MELT - 2, ARCH_LIFE, flight).toVar()
    const p = vec3(arch.x, LEVEL, arch.y).add(ahead.mul(at.x)).add(vec3(0, at.y.sub(melt.mul(3.4)), 0)).toVar()
    const way = ahead.mul(flow.z).add(vec3(0, flow.w, 0))
    const across = normalize(cross(way, p.sub(cameraPosition as any))).toVar()
    const lean = across.dot(vec3(0, flow.z, 0).sub(ahead.mul(flow.w))).toVar()
    over.assign(p.y)
    const swell = sin(flow.y.mul(0.21).sub(uTime.mul(0.9))).mul(0.12).mul(lively).add(1)
    const wide = at.z.mul(HALF).mul(swell).mul(melt.mul(0.35).add(1)).mul(smoothstep(0, 0.3, abs(lean)).mul(0.65).add(0.35))
    return p.add(across.mul(sign(lean.add(1e-4))).mul(wide))
  })() as any
  material.colorNode = Fn(() => {
    const [t, run] = [flow.x, flow.y]
    const age = flight.sub(t).sub(LATE).toVar()
    const v = at.z.mul(0.5).add(0.5).toVar()
    const lane = v.mul(TONES.length).toVar()
    const tone = tint(TONES[0]).toVar()
    TONES.slice(1).forEach((hex, i) => tone.assign(mix(tone, tint(hex), smoothstep(i + 0.72, i + 1.28, lane))))
    const middle = fract(lane).sub(0.5).toVar()
    const stream = texture(noise, vec2(run.mul(0.021).sub(uTime.mul(0.028)), v.mul(0.42))).level(0).r.toVar()
    const grain = texture(noise, vec2(run.mul(0.072).add(uTime.mul(0.017)), v.mul(0.9).add(0.3))).level(0).g.toVar()
    const cord = exp(middle.mul(middle).mul(-15)).mul(0.62).add(0.2)
    const body = cord.mul(smoothstep(0.22, 0.72, stream).mul(0.95).add(0.34)).mul(smoothstep(0, 0.1, v)).mul(smoothstep(1, 0.9, v)).toVar()

    const cells = vec2(run.mul(0.92).sub(uTime.mul(0.22).mul(lively)), v.mul(7)).toVar()
    const cell = floor(cells).toVar()
    const h = fract(sin(vec3(cell.dot(vec2(127.1, 311.7)), cell.dot(vec2(269.5, 183.3)), cell.dot(vec2(74.7, 246.1)))).mul(43758.5453)).toVar()
    const inner = cells.sub(cell).sub(h.xy.mul(0.4).add(0.3)).toVar()
    const [sx, sy] = [abs(inner.x), abs(inner.y)]
    const flare = exp(sx.mul(-24)).mul(sy.mul(2.6).oneMinus().max(0).pow(2)).add(exp(sy.mul(-24)).mul(sx.mul(2.6).oneMinus().max(0).pow(2)))
    const star = exp(length(inner).mul(-13)).mul(1.5).add(flare).mul(step(0.44, h.z)).mul(sin(uTime.mul(h.x.mul(1.5).add(0.8)).add(h.y.mul(40))).mul(0.3).add(0.8)).toVar()

    const wane = smoothstep(MELT, ARCH_LIFE, flight.add(grain.sub(0.5).mul(5)).sub(run.mul(0.018))).toVar()
    const born = smoothstep(0, 0.34, age)
    const fresh = exp(age.max(0).mul(-1.5)).toVar()
    const foot = smoothstep(LEVEL, LEVEL + 5, over)
    const glow = tone.mul(body).mul(wane.oneMinus().max(0)).mul(1.15)
    const shine = mix(tint('#fff4d6'), tone, 0.3).mul(star).mul(max(wane.oneMinus(), smoothstep(1, 0.7, wane).mul(0.55))).mul(1.5)
    const comet = tint('#fff2cc').mul(fresh).mul(exp(v.sub(0.5).pow2().mul(-9))).mul(0.95)
    return lit(glow.add(shine).add(comet).mul(born).mul(foot).mul(smoothstep(ARCH_LIFE, ARCH_LIFE - 1.4, flight)).toVar())
  })() as any
  return material
}
