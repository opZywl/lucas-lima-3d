import { DoubleSide, type DataTexture } from 'three/webgpu'
import { Fn, If, attribute, float, fwidth, int, ivec2, max, mix, normalLocal, positionGeometry, smoothstep, textureLoad, uint, varyingProperty, vec2, vec3, vec4 } from 'three/tsl'
import { painted } from '../../core/paint.ts'
import { FACE_AT, PLACE_AT, TONES_AT, type Board } from './board.ts'
import { paintCloth } from './cloth.ts'
import { paintFace } from './face.ts'
import { CHUNK, REGION, WIDE } from './tailor.ts'

const SKULL_Y = 1.415
const GRAINS = 997
const SHUFFLE = 7919

export function createPerson(board: Board, threads: DataTexture, seams: DataTexture, unit: number) {
  const who: any = attribute('who', 'vec2')
  const corner: any = positionGeometry
  const row = int(who.x)
  const read = (column: any, line: any = row) => (textureLoad as any)(board.texture, ivec2(column, line))
  const pull = (texture: DataTexture, at: any) => (textureLoad as any)(texture, ivec2(at.mod(int(WIDE)), at.div(int(WIDE))))
  const byte = (word: any, n: number) => float(word.shiftRight(uint(n * 8)).bitAnd(uint(255)))
  const half = (word: any, n: number) => float(word.shiftRight(uint(n * 16)).bitAnd(uint(65535)))

  const fetch = () => {
    const triangle = int(who.y).mul(CHUNK).add(int(corner.x)).toVar()
    const ids = pull(seams, triangle).toVar()
    const id = int(corner.y.lessThan(0.5).select(ids.x, corner.y.lessThan(1.5).select(ids.y, ids.z))).mul(2).toVar()
    const a = pull(threads, id).toVar()
    const b = pull(threads, id.add(1)).toVar()
    const point: any = vec3(half(a.x, 0) as any, half(a.x, 1) as any, half(a.y, 0) as any).sub(32768).div(unit)
    const looks = read(int(PLACE_AT + 1)).toVar()
    const k = byte(a.z, 3).div(255).mul(looks.y).oneMinus()
    const rest = vec3(point.x.mul(k), point.y.sub(SKULL_Y).mul(k).add(SKULL_Y), point.z.mul(k)).toVar()
    const grain = float(triangle.mul(int(SHUFFLE)).mod(int(GRAINS))).div(GRAINS)
    return { a, b, rest, looks, grain }
  }

  const skin = (b: any, rest: any) => {
    const rows = [vec4(0).toVar(), vec4(0).toVar(), vec4(0).toVar()] as any[]
    const add = (n: number) => {
      const column = int(byte(b.x, n)).mul(3).toVar()
      const w = byte(b.y, n).div(255).toVar()
      rows.forEach((r, i) => r.addAssign(read(column.add(i)).mul(w)))
    }
    add(0)
    for (const n of [1, 2, 3]) If(byte(b.y, n).greaterThan(0), () => add(n))
    const p = vec4(rest, 1)
    return { rows, out: vec3(rows[0].dot(p), rows[1].dot(p), rows[2].dot(p)) }
  }

  const tint: any = varyingProperty('vec4', 'v_tint')
  const trim: any = varyingProperty('vec4', 'v_trim')
  const cloth: any = varyingProperty('vec4', 'v_cloth')
  const spot: any = varyingProperty('vec4', 'v_spot')

  const transform = (shadow: boolean) =>
    Fn(() => {
      const { a, b, rest, looks, grain } = fetch()
      const place = read(int(PLACE_AT)).toVar()
      const out = vec3(place.xyz).toVar()
      const sunk = float(-9).toVar()
      const draw = () => {
        const { rows, out: skinned } = skin(b, rest)
        const now = skinned.toVar()
        If(looks.z.greaterThan(0.01), () => {
          sunk.assign(looks.z.sub(now.y))
          now.y.assign(max(now.y, looks.z.sub(0.09)))
        })
        out.addAssign(now)
        const [r, s, t] = rows.map((v) => v.xyz)
        const n = vec3(byte(a.z, 0), byte(a.z, 1), byte(a.z, 2)).sub(128).toVar()
        normalLocal.assign(vec3(s.cross(t).dot(n), t.cross(r).dot(n), r.cross(s).dot(n)).normalize())
      }
      if (shadow) {
        If(place.w.greaterThan(0.5), draw)
        return out
      }
      If(looks.w.greaterThan(grain), draw)
      const zone = int(a.y.shiftRight(uint(16)).bitAnd(uint(255)))
      const color = vec3(byte(a.w, 0), byte(a.w, 1), byte(a.w, 2)).div(255).toVar()
      tint.assign(vec4(read(zone.add(TONES_AT)).xyz.mul(color), byte(a.w, 3).div(255)))
      trim.assign(vec4(read(int(TONES_AT + 3)).xyz.mul(color), who.x))
      cloth.assign(vec4(half(b.z, 0).div(65535), half(b.z, 1).div(32767.5), byte(a.y, 3), looks.x))
      spot.assign(vec4(rest, sunk))
      return out
    })() as any

  const material = painted({ rough: 0.8 })
  material.side = DoubleSide
  material.positionNode = transform(false)
  ;(material as any).castShadowPositionNode = transform(true)

  material.colorNode = Fn(() => {
    const blur = vec2(fwidth(cloth.x), fwidth(cloth.y)).mul(0.6).toVar()
    const edge = fwidth(spot.x).add(fwidth(spot.y)).mul(0.5).clamp(0.0006, 0.02).toVar()
    const base = vec3(tint.xyz).toVar()
    const region = cloth.z
    If(region.greaterThan(0.5).and(region.lessThan(2.5)), () => {
      base.assign(paintCloth(cloth, tint.xyz, trim.xyz, blur.clamp(0.0005, 0.05)))
    }).ElseIf(region.greaterThan(3.5).and(spot.z.lessThan(-0.05)).and(spot.y.greaterThan(1.2)), () => {
      const line = int(trim.w.add(0.5))
      const brow = read(int(TONES_AT + 1), line).xyz.mul(0.55)
      base.assign(paintFace(spot, tint.xyz, brow, read(int(FACE_AT), line), read(int(FACE_AT + 1), line), read(int(FACE_AT + 2), line), edge))
    })
    If(spot.w.greaterThan(-0.05), () => {
      base.assign(mix(base, vec3(0.05, 0.44, 0.47), smoothstep(0, 0.16, spot.w).mul(0.4).add(0.45)))
      base.assign(mix(base, vec3(0.9), smoothstep(0.036, 0.022, spot.w.abs())))
    })
    return vec4(base, 1)
  })() as any
  material.aoNode = tint.w
  material.emissiveNode = tint.xyz.mul(cloth.z.sub(REGION.glow).abs().lessThan(0.5).select(float(0.55), float(0)))
  return material
}
