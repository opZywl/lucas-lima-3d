import * as THREE from 'three/webgpu'
import { Discard, Fn, attribute, cameraPosition, cos, float, length, max, mix, positionLocal, sin, smoothstep, uv, varyingProperty, vec3, vec4 } from './tsl'
import type { Layout } from '../core/layout'
import { uDelta, uNight } from '../core/uniforms'
import { cards, moving, now, past, seeded, seedOf, smeared, staged, uCalm, uSteady, veil, type Air } from './air'

const COUNT = { low: 100, medium: 180, high: 260, ultra: 350 }
const LAKESIDE = 0.34

export class Fireflies {
  readonly mesh: THREE.Mesh

  constructor(air: Air, layout: Layout) {
    const count = COUNT[air.ctx.quality.tier]
    const { ground, climate } = air.ctx
    const random = seeded(977)
    const homes = new Float32Array(count * 4)
    const share = { lucas: 0, natal: 0, praia: 0, serra: 0, mistico: 0 }
    const banks = layout.meres.flatMap(({ level, shore }) => shore.map(([x, z]) => [x, level, z, 0] as const))
    const measure = climate as unknown as { sample?(x: number, z: number, out: typeof share): typeof share }
    let made = 0
    for (let guard = 0; made < count && guard < count * 60; guard++) {
      const path = random() < LAKESIDE && banks.length ? banks : layout.river
      const [x, y, z, reach] = path[Math.floor(random() * path.length)]
      const side = random() < 0.5 ? -1 : 1
      const away = side * (reach + 1.5 + random() * random() * 11)
      const turn = random() * Math.PI
      const px = x + Math.cos(turn) * away
      const pz = z + Math.sin(turn) * away
      const floor = ground.height(px, pz)
      if (floor < y - 0.4 || floor > y + 7) continue
      if (measure.sample) {
        measure.sample(px, pz, share)
        if (share.lucas + share.natal + share.mistico < 0.5) continue
      }
      homes.set([px, floor + 0.5 + random() * 1.9, pz, random() * 100], made * 4)
      made++
    }
    const home = (attribute as any)('home', 'vec4')
    const seed = seedOf()
    const tone = varyingProperty('vec4', 'flyTone') as any
    const path = (time: any) => {
      const t = time.mul(seed.x.mul(0.35).add(0.35)).add(home.w)
      return home.xyz.add(vec3(sin(t).mul(1.5).add(sin(t.mul(2.7).add(1)).mul(0.5)), sin(t.mul(1.6).add(seed.z.mul(9))).mul(0.5).add(sin(t.mul(3.9)).mul(0.12)), cos(t.mul(0.9)).mul(1.5).add(cos(t.mul(2.3).add(4)).mul(0.45))))
    }
    const spread = (at: any, velocity: any) => {
      const away = length(at.sub(cameraPosition)).toVar()
      const size = max(float(0.075), away.mul(0.0042)).mul(smoothstep(130, 90, away))
      return smeared(at, positionLocal, size.mul(3.4), float(0), velocity)
    }
    const material = veil(air.ctx, false)
    material.positionNode = moving(
      () => {
        const at = path(now).toVar()
        const velocity = at.sub(path(past)).div(max(uDelta, 0.001)).toVar()
        const beat = sin(now.mul(seed.y.mul(0.9).add(0.8)).add(home.w.mul(7))).mul(0.5).add(0.5)
        const pulse = mix(float(0.6), beat.max(0).pow(2.2).mul(1.05).add(0.04), uCalm)
        const away = length(at.sub(cameraPosition))
        tone.assign(vec4(mix(vec3(0.72, 1, 0.22), vec3(1, 0.78, 0.2), seed.w).mul(8).mul(uSteady), pulse.mul(smoothstep(0.5, 0.85, uNight)).mul(smoothstep(0.8, 2, away))))
        return spread(at, velocity)
      },
      () => {
        const before = path(past).toVar()
        return spread(before, path(now).sub(before).div(max(uDelta, 0.001)))
      }
    )
    material.colorNode = (Fn as any)(() => {
      const r = length(uv().mul(2).sub(1)).toVar()
      Discard(r.greaterThan(1))
      const core = smoothstep(0.3, 0.26, r)
      const halo = r.oneMinus().max(0).pow(2.6).mul(0.16)
      return vec4(tone.rgb.mul(core.mul(0.55).add(halo)).mul(tone.a), 0)
    })()
    this.mesh = staged(cards(made, { home: new THREE.InstancedBufferAttribute(homes.subarray(0, made * 4), 4) }, 47), material, 'fireflies', 5)
  }

  update(night: number) {
    this.mesh.visible = night > 0.5
  }
}
