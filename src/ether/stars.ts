import * as THREE from 'three/webgpu'
import * as tsl from 'three/tsl'
import { uTime } from '../core/uniforms.ts'
import type { Bones } from './bones.ts'
import { airy, RINGS, single, tint, type Dials } from './dials.ts'
import { LEVEL } from './stag/plan.ts'
import { RING_LIFE, RING_REACH } from './stag/waves.ts'

const { Fn, If, abs, atan, attribute, cameraPosition, cos, cross, exp, float, int, length, max, mix, normalize, sin, smoothstep, step, texture, varyingProperty, vec2, vec3, vec4 } = tsl as any

const LINE = 0
const STAR = 1
const RING = 2
const RISE = 3
const FOOT = 4
const MIST = 5
const RISERS = 8
const PUFFS = 7

type Node = [name: string, bone: string, x: number, y: number, z: number, pull: number, size: number]

const SPINE: Node[] = [
  ['nose', 'head', 0, 30.2, -19.2, 1, 1],
  ['brow', 'head', 0, 33.7, -14.6, 0.7, 1.35],
  ['nape', 'neck4', 0, 29.6, -13.8, 1.8, 0.9],
  ['throat', 'neck3', 0, 26.6, -13.6, 2.3, 1.1],
  ['crest', 'neck2', 0, 23.6, -11.8, 3.2, 1],
  ['heart', 'neck', 0, 20.6, -8.6, 4.8, 1.9],
  ['back', 'chest', 0, 20.8, -2.6, 4.9, 1.1],
  ['loin', 'loin', 0, 20.7, 2.7, 4.2, 0.9],
  ['hips', 'hips', 0, 20.6, 7.2, 4.8, 1.6],
  ['tail', 'tail', 0, 21, 11.2, 1.8, 1]
]

const leg = (side: 'R' | 'L', x: number): Node[] => [
  [`shoulder${side}`, `arm${side}`, 2.6 * x, 18.4, -9.4, 2.7, 1.1],
  [`elbow${side}`, `fore${side}`, 2.5 * x, 15.2, -7.1, 1.9, 0.9],
  [`knee${side}`, `shank${side}`, 2.35 * x, 8.7, -7.6, 1.1, 1.2],
  [`wrist${side}`, `hoof${side}`, 2.3 * x, 2.8, -7.6, 0.9, 1],
  [`thigh${side}`, `thigh${side}`, 2.6 * x, 19.2, 6.6, 3, 1.1],
  [`stifle${side}`, `shin${side}`, 2.75 * x, 15.4, 3.9, 2.2, 1],
  [`hock${side}`, `hock${side}`, 2.55 * x, 9.2, 10.2, 1.1, 1.3],
  [`heel${side}`, `toe${side}`, 2.5 * x, 2.8, 8.9, 0.9, 1]
]

const NODES = [...SPINE, ...leg('R', 1), ...leg('L', -1)]
const both = (pairs: [string, string][]) => ['R', 'L'].flatMap((side) => pairs.map(([a, b]) => [a.replace('?', side), b.replace('?', side)] as [string, string]))
const LINKS: [string, string][] = [
  ...SPINE.slice(1).map(([name], i) => [SPINE[i][0], name] as [string, string]),
  ...both([['heart', 'shoulder?'], ['shoulder?', 'elbow?'], ['elbow?', 'knee?'], ['knee?', 'wrist?'], ['hips', 'thigh?'], ['thigh?', 'stifle?'], ['stifle?', 'hock?'], ['hock?', 'heel?']])
]
const FEET = ['wristR', 'wristL', 'heelR', 'heelL']

const NEVER = 1e3

const paths = () => {
  const far = new Map(NODES.map(([name]) => [name, FEET.map((foot): number => (foot === name ? 0 : NEVER))]))
  const spot = new Map(NODES.map(([name, , x, y, z]) => [name, [x, y, z]]))
  const gap = (a: string, b: string) => Math.hypot(...spot.get(a)!.map((v, k) => v - spot.get(b)![k]))
  for (let round = 0; round < NODES.length; round++)
    for (const [a, b] of LINKS)
      for (let k = 0; k < 4; k++) {
        const [pa, pb] = [far.get(a)!, far.get(b)!]
        const step = gap(a, b)
        pa[k] = Math.min(pa[k], pb[k] + step)
        pb[k] = Math.min(pb[k], pa[k] + step)
      }
  return far
}

export function starGeometry(bones: Bones) {
  const columns: Record<'position' | 'base' | 'tip' | 'mark' | 'ways', number[]> = { position: [], base: [], tip: [], mark: [], ways: [] }
  const index: number[] = []
  const far = paths()
  const joint = (name: string) => {
    const [, bone, x, y, z, pull, size] = NODES.find(([own]) => own === name)!
    return { at: [x, y, z, bones.index(bone)], pull, size, ways: far.get(name)! }
  }
  const quad = (kind: number, seed: number, make: (x: number, y: number) => { from: number[]; to: number[]; pull?: number; ways?: number[] }) => {
    const first = columns.mark.length / 4
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const { from, to, pull = 0, ways = [NEVER, NEVER, NEVER, NEVER] } = make(x, y)
      columns.position.push(x, y, pull)
      columns.base.push(...from)
      columns.tip.push(...to)
      columns.mark.push(kind, seed, 0, 0)
      columns.ways.push(...ways)
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  const none = [0, 0, 0, 0]
  LINKS.forEach(([a, b], i) => {
    const [p, q] = [joint(a), joint(b)]
    quad(LINE, i, (x) => ({ from: p.at, to: q.at, pull: x < 0 ? p.pull : q.pull, ways: x < 0 ? p.ways : q.ways }))
  })
  NODES.forEach(([name], i) => {
    const { at, pull, size, ways } = joint(name)
    quad(STAR, i, () => ({ from: at, to: [size, 0, 0, 0], pull, ways }))
  })
  for (let i = 0; i < RINGS; i++) quad(RING, i, () => ({ from: [0, 0, 0, i], to: none }))
  for (let i = 0; i < RINGS; i++) for (let k = 0; k < RISERS; k++) quad(RISE, (i * RISERS + k * 0.618) % 1, () => ({ from: [0, 0, 0, i], to: [(k + 0.31 * i) / RISERS, (k * 0.618 + i * 0.37) % 1, (k * 0.414 + i * 0.73) % 1, 0] }))
  for (let i = 0; i < 4; i++) quad(FOOT, i, () => ({ from: [0, 0, 0, i], to: none }))
  for (let i = 0; i < PUFFS; i++) quad(MIST, i, () => ({ from: none, to: [(i * 0.618) % 1, (i * 0.414) % 1, (i * 0.732) % 1, i / PUFFS] }))
  const geometry = new THREE.BufferGeometry()
  for (const [name, list] of Object.entries(columns)) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(list), name === 'position' ? 3 : 4))
  geometry.setIndex(index)
  return geometry
}

export function starLight(dials: Dials, noise: THREE.Texture, glass = false) {
  const corner = attribute('position', 'vec3') as any
  const mark = attribute('mark', 'vec4') as any
  const ways = attribute('ways', 'vec4') as any
  const seen = varyingProperty('vec4', 'v_seen') as any
  const { material, lit } = airy('constellation', glass)
  material.positionNode = Fn(() => {
    const from = attribute('base', 'vec4').toVar()
    const to = attribute('tip', 'vec4').toVar()
    const kind = mark.x
    const eye = cameraPosition as any
    const p = vec3(0).toVar()
    const right = vec3(1, 0, 0).toVar()
    const up = vec3(0, 1, 0).toVar()
    const pull = corner.z.toVar()
    seen.assign(vec4(0, 1, 0, 0))
    const bill = (at: any, size: any) => {
      const away = normalize(at.sub(eye)).toVar()
      right.assign(normalize(cross(away, vec3(0, 1, 0))))
      up.assign(cross(right, away))
      p.assign(at.add(right.mul(corner.x.mul(size))).add(up.mul(corner.y.mul(size))))
    }
    If(kind.lessThan(LINE + 0.5), () => {
      const a = single(dials, from)
      const b = single(dials, to)
      const along = b.sub(a).toVar()
      const at = a.add(along.mul(corner.x.mul(0.44).add(0.5))).toVar()
      const away = at.sub(eye).toVar()
      const wide = max(float(0.3), length(away).mul(0.0021)).toVar()
      right.assign(normalize(cross(normalize(along), normalize(away))))
      p.assign(at.add(right.mul(corner.y.mul(wide))))
      seen.assign(vec4(wide, 1, 0, 0))
    })
      .ElseIf(kind.lessThan(STAR + 0.5), () => {
        const at = single(dials, from)
        const beat = sin(uTime.mul(0.9).sub(ways.x.min(ways.z).mul(0.16)).add(mark.y.mul(0.7))).mul(0.16).add(1)
        bill(at, max(float(1.15), length(at.sub(eye)).mul(0.0105)).mul(to.x).mul(beat))
      })
      .ElseIf(kind.lessThan(RING + 0.5), () => {
        const ring = dials.rings.element(int(from.w.add(0.5))).toVar()
        const grand = ring.w.sub(1).max(0).toVar()
        const live = step(ring.z, RING_LIFE).mul(step(0.001, ring.w)).mul(grand.mul(2.2).add(1)).mul(glass ? 0 : RING_REACH).toVar()
        p.assign(vec3(ring.x.add(corner.x.mul(live)), LEVEL + 0.05, ring.y.add(corner.y.mul(live))))
        pull.assign(length(p.sub(eye)).mul(0.004).add(0.06))
        seen.assign(vec4(ring.z.div(RING_LIFE), ring.w.min(1.15), grand, 0))
      })
      .ElseIf(kind.lessThan(RISE + 0.5), () => {
        const ring = dials.rings.element(int(from.w.add(0.5))).toVar()
        const age = ring.z.sub(to.z.mul(0.5)).toVar()
        const k = age.div(RING_LIFE - 0.5).clamp(0, 1).toVar()
        const live = step(0, age).mul(step(ring.z, RING_LIFE)).mul(step(0.001, ring.w))
        const turn = to.x.mul(6.283)
        const out = to.y.mul(3.4).add(1.1).add(k.mul(2.2)).toVar()
        const at = vec3(ring.x.add(cos(turn).mul(out)), k.mul(to.z.mul(4).add(2.4)).add(LEVEL + 0.15), ring.y.add(sin(turn).mul(out))).toVar()
        const size = max(float(0.34).add(to.y.mul(0.3)), length(at.sub(eye)).mul(0.0045)).mul(sin(k.mul(3.1416)).max(0).pow(0.6)).mul(live)
        bill(at, size)
        seen.assign(vec4(k, ring.w, to.y, 0))
      })
      .ElseIf(kind.lessThan(FOOT + 0.5), () => {
        const foot = dials.feet.element(int(from.w.add(0.5))).toVar()
        p.assign(vec3(foot.x.add(corner.x.mul(glass ? 0 : 3.4)), LEVEL + 0.04, foot.z.add(corner.y.mul(glass ? 0 : 3.4))))
        pull.assign(length(p.sub(eye)).mul(0.004).add(0.05))
        seen.assign(vec4(0, foot.w, 0, 0))
      })
      .Else(() => {
        const { mouth, gust } = dials
        const age = mouth.w.sub(to.w.mul(0.7)).toVar()
        const k = age.div(2.6).clamp(0, 1).toVar()
        const live = step(0, age).mul(step(age, 2.6))
        const spread = vec3(to.x.sub(0.5), to.y.sub(0.35), to.z.sub(0.5)).mul(k.mul(3.4))
        const at = mouth.xyz.add(gust.mul(k.oneMinus().max(0).pow(2).oneMinus().mul(3.6))).add(spread).toVar()
        bill(at, k.mul(1.5).add(0.45).mul(live))
        seen.assign(vec4(k, 1, to.x, 0))
      })
    p.addAssign(normalize(eye.sub(p)).mul(pull))
    return p
  })() as any
  material.colorNode = Fn(() => {
    const kind = mark.x
    const at = corner.xy
    const tone = vec3(0).toVar()
    const run = dials.pulse.mul(15).sub(ways).div(2.1).toVar()
    const surge = exp(run.mul(run).negate()).mul(exp(ways.mul(-0.028))).toVar()
    const spark = surge.x.add(surge.y).add(surge.z).add(surge.w).min(1.4).mul(dials.lively).toVar()
    const still = sin(ways.x.min(ways.y).min(ways.z.min(ways.w)).mul(0.33).sub(uTime.mul(1.15))).mul(0.5).add(0.5).toVar()
    const r = length(at).toVar()
    If(kind.lessThan(LINE + 0.5), () => {
      const across = at.y.abs()
      const core = exp(across.mul(across).mul(-26)).add(exp(across.mul(across).mul(-4)).mul(0.22)).mul(smoothstep(1, 0.9, abs(at.x)))
      tone.assign(mix(tint('#a9c9ff'), tint('#fff0c8'), spark.min(1)).mul(core).mul(still.mul(still).mul(0.34).add(0.42).add(spark.mul(1.5))))
    })
      .ElseIf(kind.lessThan(STAR + 0.5), () => {
        const [ax, ay] = [abs(at.x), abs(at.y)]
        const beam = (a: any, b: any) => exp(a.mul(-19)).mul(b.oneMinus().max(0).pow(2.4))
        const flare = beam(ax, ay).add(beam(ay, ax)).toVar()
        const core = exp(r.mul(r).mul(-46)).mul(1.9).add(exp(r.mul(r).mul(-7)).mul(0.3)).mul(smoothstep(1, 0.7, r))
        tone.assign(mix(tint('#cfe0ff'), tint('#fff2cf'), spark.mul(0.7).add(0.3).min(1)).mul(core.add(flare.mul(0.95))).mul(still.mul(0.35).add(0.72).add(spark.mul(1.1))))
      })
      .ElseIf(kind.lessThan(RING + 0.5), () => {
        const k = seen.x.toVar()
        const out = r.mul(RING_REACH).toVar()
        const ease = k.oneMinus().max(0).pow(2).oneMinus()
        const turn = atan(at.y, at.x).div(6.283).toVar()
        const torn = texture(noise, vec2(turn.mul(3), out.mul(0.045).sub(uTime.mul(0.04)))).level(0).r
        const wave = (reach: any, wide: any) => {
          const d = out.sub(reach).div(wide)
          return exp(d.mul(d).negate())
        }
        const first = wave(ease.mul(14).add(0.4), k.mul(0.5).add(0.26))
        const second = wave(ease.mul(9.4), k.mul(0.42).add(0.2)).mul(0.55)
        const third = wave(ease.mul(5.4), k.mul(0.3).add(0.16)).mul(0.35)
        const bloom = exp(out.mul(-0.55)).mul(k.oneMinus().max(0).pow(5)).mul(mix(1.5, 0.24, seen.z.min(1)))
        const fade = k.oneMinus().max(0).pow(1.25).mul(smoothstep(1, 0.93, r))
        tone.assign(mix(tint('#fff1c9'), tint('#5fe9ff'), smoothstep(0.05, 0.6, k)).mul(first.add(second).add(third).mul(torn.mul(1.2).add(0.45)).add(bloom)).mul(fade).mul(seen.y).mul(1.35))
      })
      .ElseIf(kind.lessThan(RISE + 0.5), () => {
        const [ax, ay] = [abs(at.x), abs(at.y)]
        const flare = exp(ax.mul(-13)).mul(ay.oneMinus().max(0).pow(2)).add(exp(ay.mul(-13)).mul(ax.oneMinus().max(0).pow(2)))
        const twinkle = sin(uTime.mul(5).add(seen.z.mul(40))).mul(0.25).mul(dials.lively).add(0.75)
        tone.assign(mix(tint('#fff0c4'), tint('#8df5ff'), seen.z).mul(exp(r.mul(r).mul(-16)).mul(1.4).add(flare.mul(0.9))).mul(twinkle).mul(seen.y).mul(seen.x.oneMinus().mul(0.8).add(0.3)))
      })
      .ElseIf(kind.lessThan(FOOT + 0.5), () => {
        const d = r.mul(3.4).toVar()
        const lap = exp(d.sub(1.5).mul(2.6).pow2().negate()).mul(0.55)
        tone.assign(mix(tint('#aef4ff'), tint('#fff0c8'), exp(d.mul(-0.8))).mul(exp(d.mul(d).mul(-0.42)).mul(0.62).add(lap)).mul(smoothstep(1, 0.7, r)).mul(seen.y))
      })
      .Else(() => {
        const puff = exp(r.mul(r).mul(-3.4)).sub(0.035).max(0)
        const wisp = texture(noise, at.mul(0.16).add(vec2(seen.z, uTime.mul(0.03)))).level(0).g
        tone.assign(mix(tint('#dff4ff'), tint('#a58cff'), seen.x).mul(puff).mul(smoothstep(0.3, 0.7, wisp)).mul(seen.x.oneMinus().max(0).pow(1.2)).mul(0.95))
      })
    return lit(tone.mul(dials.shine).toVar())
  })() as any
  return material
}
