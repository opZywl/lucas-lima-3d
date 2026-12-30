import type { DataTexture } from 'three/webgpu'
import { Discard, Fn, If, attribute, cameraPosition, cross, float, int, interleavedGradientNoise, ivec2, max, min, mix, normalLocal, positionGeometry, screenCoordinate, sin, smoothstep, textureLoad, uint, varyingProperty, vec2, vec3, vec4 } from 'three/tsl'
import { painted } from '../../core/paint.ts'
import { uLamp, uNight, uTime } from '../../core/uniforms.ts'
import { HEAD, LINE, type Heap } from './heap.ts'
import { CHUNK, WIDE, type Pack } from './pack.ts'
import { RIP } from './puppet.ts'

const WARM = [2.7, 1.4, 0.44] as const
const EMBER = [3.4, 1.1, 0.12] as const
const SOUND = 2
const SHEER = 3
const GONE = 1.6
const WHOLE = 4.6

const spun = (q: any, v: any) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2))

export function createSkin(heap: Heap, { meta, woven }: Pack) {
  const who: any = attribute('who', 'vec2')
  const corner: any = positionGeometry
  const cell = (at: any) => (textureLoad as any)(heap.texture, ivec2(at.mod(int(LINE)), at.div(int(LINE))))
  const pull = (texture: DataTexture, at: any) => (textureLoad as any)(texture, ivec2(at.mod(int(WIDE)), at.div(int(WIDE))))
  const byte = (word: any, n: number): any => float(word.shiftRight(uint(n * 8)).bitAnd(uint(255)))
  const half = (word: any, n: number): any => float(word.shiftRight(uint(n * 16)).bitAnd(uint(65535)))
  const tone: any = varyingProperty('vec4', 'v_hunt_tone')
  const state: any = varyingProperty('vec4', 'v_hunt_state')

  const transform = (shadow: boolean) =>
    Fn(() => {
      const start = int(who.x).toVar()
      const place = cell(start).toVar()
      const out = vec3(place.xyz).toVar()
      const draw = () => {
        const spin = cell(start.add(1)).toVar()
        const looks = cell(start.add(2)).toVar()
        const ids = pull(woven.seams, int(who.y).mul(CHUNK).add(int(corner.x)).toVar()).toVar()
        const a = pull(woven.threads, int(corner.y.lessThan(0.5).select(ids.x, corner.y.lessThan(1.5).select(ids.y, ids.z))).toVar()).toVar()
        const flat: any = vec2(byte(a.z, 0), byte(a.z, 1)).div(127.5).sub(1).toVar()
        const up = flat.x.abs().add(flat.y.abs()).oneMinus().toVar()
        const fold = up.negate().max(0)
        const n = vec3(flat.x.sub(flat.x.sign().mul(fold)), up, flat.y.sub(flat.y.sign().mul(fold))).normalize().toVar()
        const still: any = vec3(half(a.x, 0), half(a.x, 1), half(a.y, 0)).sub(32768).div(meta.unit).toVar()
        const belly = byte(a.w, 1).sub(128).div(meta.belly).toVar()
        const wave = sin((uTime as any).mul(5.2).add(still.z.mul(1.9)).sub(still.y.mul(1.3)).add(still.x.mul(0.8)))
        const from = vec4(still.add(n.mul(belly.mul(looks.x.sub(0.6).add(looks.y.mul(wave))))), 1).toVar()
        const share = byte(a.z, 2).div(255).toVar()
        const limbs = start.add(HEAD).toVar()
        const first = limbs.add(int(byte(a.y, 2)).mul(3)).toVar()
        const rows = [0, 1, 2].map((i) => cell(first.add(i)).mul(share).toVar()) as any[]
        If(share.lessThan(0.999), () => {
          const second = limbs.add(int(byte(a.y, 3)).mul(3)).toVar()
          rows.forEach((r, i) => r.addAssign(cell(second.add(i)).mul(share.oneMinus())))
        })
        const arm = spun(spin, vec3(rows[0].dot(from), rows[1].dot(from), rows[2].dot(from)).toVar()).mul(place.w.abs()).toVar()
        out.addAssign(arm)
        normalLocal.assign(spun(spin, vec3(rows[0].xyz.dot(n), rows[1].xyz.dot(n), rows[2].xyz.dot(n)).toVar()).normalize())
        if (shadow) return
        const sea = cell(start.add(3)).toVar()
        const dye = cell(int(sea.x).add(int(byte(a.w, 0)))).toVar()
        const order = byte(a.w, 3).toVar()
        const cloth = order.lessThan(254.5)
        const worn = looks.z.max(0).toVar()
        const holes = worn.div(RIP).floor().toVar()
        const char = worn.sub(holes.mul(RIP)).toVar()
        const burnt = cloth.and(char.greaterThan(0.001)).select(order.div(250).sub(char), float(SOUND))
        const torn = cloth.and(holes.greaterThan(0.5)).select(order.div(250).sub(holes.mul(0.01)).mul(40).add(0.09), float(SOUND))
        const soot = cloth.select(float(0), char.mul(0.62)).oneMinus()
        const flicker = sin((uTime as any).mul(11).add(place.x)).mul(sin((uTime as any).mul(7.3).add(place.z))).mul(0.07).add(0.95)
        tone.assign(vec4(dye.xyz.mul(soot), byte(a.z, 3).div(255)))
        state.assign(vec4(sea.y.add(arm.x.mul(sea.z)).add(arm.z.mul(sea.w)).sub(out.y), dye.w.mul(looks.w).mul(flicker), byte(a.w, 2).div(255).mul(looks.w).mul(flicker), min(burnt, torn)))
        If(looks.z.lessThan(0), () => {
          state.w.assign(smoothstep(GONE, WHOLE, out.distance(cameraPosition)).add(SHEER))
        })
      }
      if (shadow) If(place.w.greaterThan(0), draw)
      else draw()
      return out
    })() as any

  const material = painted({ rough: 0.84 })
  material.positionNode = transform(false)
  ;(material as any).castShadowPositionNode = transform(true)
  material.colorNode = Fn(() => {
    Discard(state.w.lessThan(0))
    If(state.w.greaterThan(SOUND), () => {
      Discard((interleavedGradientNoise as any)(screenCoordinate.xy).greaterThan(state.w.sub(SHEER)))
    })
    const base = tone.xyz.toVar()
    base.assign(mix(base, vec3(0.03, 0.02, 0.03), smoothstep(0.2, 0.07, state.w)))
    If(state.x.greaterThan(-0.1), () => {
      base.assign(mix(base, vec3(0.04, 0.24, 0.3), smoothstep(0, 0.9, state.x).mul(0.35).add(0.4)))
      base.assign(mix(base, vec3(0.88, 0.95, 0.95), smoothstep(0.1, 0.055, state.x.abs())))
    })
    return vec4(base, 1)
  })() as any
  material.aoNode = tone.w
  material.emissiveNode = Fn(() => {
    const lamps = vec3(...WARM).mul(state.z.mul(max(uNight as any, uLamp as any).mul(0.85).add(0.15)))
    const edge = vec3(...EMBER).mul(smoothstep(0.085, 0.0, max(state.w, 0)))
    return tone.xyz.mul(lamps.add(state.y)).add(edge)
  })() as any
  return material
}
