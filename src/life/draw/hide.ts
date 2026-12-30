import type { DataTexture } from 'three/webgpu'
import { Fn, If, attribute, cross, float, int, ivec2, mix, normalLocal, positionGeometry, smoothstep, textureLoad, uint, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl'
import { painted } from '../../core/paint.ts'
import { CHUNK, WIDE } from '../../people/draw/tailor.ts'
import { LOOKS_AT, PLACE_AT, SPIN_AT, TONES_AT, type Board } from './board.ts'
import type { Zoo } from './zoo.ts'

const spun = (q: any, v: any) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2))

export function createHide(board: Board, { meta, threads, seams }: Zoo<string>) {
  const lid: any = uniform(1 / meta.shut)
  const who: any = attribute('who', 'vec2')
  const corner: any = positionGeometry
  const read = (column: any) => (textureLoad as any)(board.texture, ivec2(column, int(who.x)))
  const pull = (texture: DataTexture, at: any) => (textureLoad as any)(texture, ivec2(at.mod(int(WIDE)), at.div(int(WIDE))))
  const byte = (word: any, n: number): any => float(word.shiftRight(uint(n * 8)).bitAnd(uint(255)))
  const half = (word: any, n: number): any => float(word.shiftRight(uint(n * 16)).bitAnd(uint(65535)))
  const tone: any = varyingProperty('vec4', 'v_tone')
  const bath: any = varyingProperty('vec3', 'v_bath')

  const transform = (shadow: boolean) =>
    Fn(() => {
      const place = read(int(PLACE_AT)).toVar()
      const looks = read(int(LOOKS_AT)).toVar()
      const out = vec3(place.xyz).toVar()
      const draw = () => {
        const ids = pull(seams, int(who.y).mul(CHUNK).add(int(corner.x)).toVar()).toVar()
        const a = pull(threads, int(corner.y.lessThan(0.5).select(ids.x, corner.y.lessThan(1.5).select(ids.y, ids.z))).toVar()).toVar()
        const closing: any = vec3(byte(a.w, 1), byte(a.w, 2), byte(a.w, 3)).sub(128).mul(lid)
        const still: any = vec3(half(a.x, 0), half(a.x, 1), half(a.y, 0)).sub(32768).div(meta.unit)
        const from = vec4(still.add(closing.mul(looks.x)), 1).toVar()
        const share = byte(a.z, 2).div(255).toVar()
        const first = int(byte(a.y, 2)).mul(3).toVar()
        const rows = [0, 1, 2].map((i) => read(first.add(i)).mul(share).toVar()) as any[]
        If(share.lessThan(0.999), () => {
          const second = int(byte(a.y, 3)).mul(3).toVar()
          rows.forEach((r, i) => r.addAssign(read(second.add(i)).mul(share.oneMinus())))
        })
        const spin = read(int(SPIN_AT)).toVar()
        out.addAssign(spun(spin, vec3(rows[0].dot(from), rows[1].dot(from), rows[2].dot(from)).toVar()).mul(place.w))
        const flat: any = vec2(byte(a.z, 0), byte(a.z, 1)).div(127.5).sub(1).toVar()
        const up = flat.x.abs().add(flat.y.abs()).oneMinus().toVar()
        const fold = up.negate().max(0)
        const n = vec3(flat.x.sub(flat.x.sign().mul(fold)), up, flat.y.sub(flat.y.sign().mul(fold))).toVar()
        normalLocal.assign(spun(spin, vec3(rows[0].xyz.dot(n), rows[1].xyz.dot(n), rows[2].xyz.dot(n)).toVar()).normalize())
        if (shadow) return
        const dye = read(int(byte(a.w, 0)).add(TONES_AT)).toVar()
        tone.assign(vec4(dye.xyz, byte(a.z, 3).div(255)))
        bath.assign(vec3(looks.y.sub(out.y), looks.z, dye.w.sub(1)))
      }
      if (shadow) If(looks.w.greaterThan(0.5), draw)
      else draw()
      return out
    })() as any

  const material = painted({ rough: 0.82 })
  material.positionNode = transform(false)
  ;(material as any).castShadowPositionNode = transform(true)
  material.colorNode = Fn(() => {
    const base = tone.xyz.mul(bath.y.mul(0.2).oneMinus()).toVar()
    If(bath.x.greaterThan(-0.06), () => {
      base.assign(mix(base, vec3(0.05, 0.44, 0.47), smoothstep(0, 0.2, bath.x).mul(0.4).add(0.45)))
      base.assign(mix(base, vec3(0.9), smoothstep(0.045, 0.028, bath.x.abs())))
    })
    return vec4(base, 1)
  })() as any
  material.emissiveNode = tone.xyz.mul(bath.z)
  material.aoNode = tone.w
  return material
}
