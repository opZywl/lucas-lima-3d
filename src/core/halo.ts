import * as THREE from 'three/webgpu'
import { Fn, clamp, dot, float, ivec2, length, max, min, rtt, screenUV, smoothstep, textureSize, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import { release } from './held'

const LEVELS = [0.85, 0.8, 0.75, 0.6]
const START = 1.05
const SIDE = 4
const CLEAR = 1.4

const draw = (shader: any, scale: number): any =>
  (rtt as any)((Fn as any)(shader)(), null, null, { type: THREE.HalfFloatType, resolutionScale: scale, depthBuffer: false })

const shrink = (source: any, at: any, reach: number) => {
  const texel = vec2(1).div(vec2((textureSize as any)(source, 0))).mul(reach).toVar()
  const sum = source.sample(at).mul(4).toVar()
  for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) sum.addAssign(source.sample(at.add(texel.mul(vec2(x, y)))))
  return sum.div(8)
}

const spread = (source: any, at: any) => {
  const size = vec2((textureSize as any)(source, 0)).toVar()
  const spot = at.mul(size).sub(0.5).toVar()
  const part: any = spot.fract().toVar()
  const base = spot.floor().add(0.5).toVar()
  const rest: any = part.oneMinus().toVar()
  const w0: any = rest.mul(rest).mul(rest).div(6).toVar()
  const w1: any = part.mul(part).mul(part.mul(3).sub(6)).add(4).div(6).toVar()
  const w3: any = part.mul(part).mul(part).div(6).toVar()
  const w2: any = float(1).sub(w0).sub(w1).sub(w3).toVar()
  const g0: any = w0.add(w1).toVar()
  const g1: any = w2.add(w3).toVar()
  const h0: any = base.add(w1.div(g0)).sub(1).div(size).toVar()
  const h1: any = base.add(w3.div(g1)).add(1).div(size).toVar()
  return source
    .sample(h0)
    .mul(g0.x.mul(g0.y))
    .add(source.sample(vec2(h1.x, h0.y)).mul(g1.x.mul(g0.y)))
    .add(source.sample(vec2(h0.x, h1.y)).mul(g0.x.mul(g1.y)))
    .add(source.sample(h1).mul(g1.x.mul(g1.y)))
}

export class Halo {
  readonly power = uniform(0.2)
  readonly glare = uniform(5)
  readonly shaft = uniform(0)
  readonly spot = uniform(new THREE.Vector2(0.5, 0.5))
  readonly aspect = uniform(1.6)
  readonly #smears: any[] = []
  readonly #levels: any[] = []
  readonly #beams: any = null

  constructor(beauty: any, beams: boolean) {
    const first = draw(() => {
      const corner = ivec2(uv().mul(vec2((textureSize as any)(beauty, 0))).sub(1.5) as any).toVar()
      const glow = vec3(0).toVar()
      const open = float(0).toVar()
      for (let y = 0; y < SIDE; y++) {
        for (let x = 0; x < SIDE; x++) {
          const seen = beauty.load(corner.add(ivec2(x, y))).toVar()
          const full = release(seen.rgb.max(0).toVar()).toVar()
          const peak = max(full.r, max(full.g, full.b)).toVar()
          const held = full.mul(min((this.glare as any).div(max(peak, 0.001)), 1))
          glow.addAssign(held.mul(smoothstep(START - 0.12, START + 0.35, peak)))
          open.addAssign(seen.a.oneMinus().max(0).mul(min(peak, CLEAR)))
        }
      }
      return vec4(glow, open).div(SIDE * SIDE)
    }, 0.25)
    this.#levels.push(first)
    for (let i = 1; i < LEVELS.length; i++) {
      const source = this.#levels[i - 1]
      this.#levels.push(draw(() => vec4(shrink(source, uv(), 1.2).rgb, 1), 0.25 / 2 ** i))
    }
    if (!beams) return
    const smear = (read: (at: any) => any, stride: number, taps: number, fall: number) => {
      const node = draw(() => {
        const step = this.spot.sub(uv()).mul(0.9 * stride).toVar()
        const start = uv()
        const sum = vec3(0).toVar()
        let total = 0
        for (let k = 0; k < taps; k++) {
          const weight = fall ** k
          total += weight
          sum.addAssign(read(clamp(start.add(step.mul(k)), 0.001, 0.999)).mul(weight))
        }
        return vec4(sum.div(total), 1)
      }, 0.25)
      this.#smears.push(node)
      return node
    }
    const open = (at: any) => {
      const near = smoothstep(0.85, 0, length(at.sub(this.spot).mul(vec2(this.aspect, 1)))).toVar()
      return vec3(first.sample(at).a.mul(near).mul(near))
    }
    const short = smear(open, 1 / 64, 8, 1)
    this.#beams = smear((at) => short.sample(at).rgb, 1 / 8, 8, 0.84)
  }

  over(colour: any, warmth: any) {
    const sum: any = vec3(0).toVar()
    let total = 0
    this.#levels.forEach((level, i) => {
      sum.addAssign(spread(level, screenUV).rgb.mul(LEVELS[i]))
      total += LEVELS[i]
    })
    const lit = colour.add(sum.div(total).mul(this.power).mul(3.4)).toVar()
    if (!this.#beams) return lit
    const beam = this.#beams.sample(screenUV).r.mul(this.shaft)
    return lit.add(warmth.mul(beam).mul(float(1).add(dot(lit, vec3(0.05)))))
  }

  sync() {
    const live = this.shaft.value > 0.001
    for (const node of this.#smears) node.autoUpdate = live
  }
}
