import type { DataTexture } from 'three/webgpu'
import { Fn, If, attribute, bool, cross, float, int, interleavedGradientNoise, ivec2, max, min, mix, normalLocal, normalView, normalWorld, positionGeometry, positionView, positionViewDirection, screenCoordinate, smoothstep, textureLoad, uint, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl'
import { painted } from '../../core/paint.ts'
import type { Zoo } from '../../life/draw/zoo.ts'
import { CHUNK, WIDE } from '../../people/draw/tailor.ts'
import { BONES, LOOKS_AT, OWN_ZONES, PLACE_AT, SIGNS_AT, SPIN_AT, TONES, TONES_AT, type Loom } from './board.ts'
import { nightSkin, ownGlow, ownShade } from './night.ts'
import { BEND, CLOSE, GRIP, SCALE, WRAP } from './signs.ts'

const THIN = 0.8
const WHOLE = 2.6
const ARM = OWN_ZONES + 10
const PAW = OWN_ZONES + 12
const LIP = PAW + 8
const SAG = LIP + 1
const spun = (q: any, v: any) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2))

export function createSkin(board: Loom, { meta, threads, seams }: Zoo<string>, veil: any) {
  const lid: any = uniform(1 / meta.shut)
  const who: any = attribute('who', 'vec2')
  const corner: any = positionGeometry
  const read = (column: any) => (textureLoad as any)(board.texture, ivec2(column, int(who.x)))
  const bone = (index: any, i: number) => (textureLoad as any)(board.texture, ivec2(index.mod(int(BONES)).mul(3).add(i), int(who.x).add(index.div(int(BONES)))))
  const sign = (i: number) => (textureLoad as any)(board.texture, ivec2(int(SIGNS_AT + i), int(board.own + 1)))
  const pull = (texture: DataTexture, at: any) => (textureLoad as any)(texture, ivec2(at.mod(int(WIDE)), at.div(int(WIDE))))
  const byte = (word: any, n: number): any => float(word.shiftRight(uint(n * 8)).bitAnd(uint(255)))
  const half = (word: any, n: number): any => float(word.shiftRight(uint(n * 16)).bitAnd(uint(65535)))
  const tone: any = varyingProperty('vec4', 'v_tone')
  const bath: any = varyingProperty('vec3', 'v_bath')
  const bare: any = varyingProperty('vec4', 'v_bare')
  const own = nightSkin(bare, tone.w, sign, (meta.species.breu as any).tips.eye)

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
        const zone = int(byte(a.w, 0)).toVar()
        const shut = looks.x.toVar()
        const curl = float(0).toVar()
        If(zone.greaterThanEqual(int(OWN_ZONES)), () => {
          const pair = sign(CLOSE / 4).toVar()
          shut.assign(zone.greaterThanEqual(int(ARM)).select(pair.y, pair.x))
          If(zone.greaterThanEqual(int(PAW)), () => {
            const grip = sign(GRIP / 4).toVar()
            const paw = zone.sub(int(PAW)).div(int(2)).toVar()
            shut.assign(paw.greaterThanEqual(int(4)).select(zone.greaterThanEqual(int(SAG)).select(pair.w, pair.z), paw.greaterThanEqual(int(2)).select(paw.equal(int(3)).select(grip.w, grip.z), paw.equal(int(1)).select(grip.y, grip.x))))
            curl.assign(paw.lessThan(int(4)).select((min as any)(closing.length().mul(SCALE * BEND).sqrt(), WRAP).mul(shut), 0))
          })
        })
        const from = vec4(still.add(closing.mul(shut)), 1).toVar()
        const share = byte(a.z, 2).div(255).toVar()
        const first = int(byte(a.y, 2)).toVar()
        const rows = [0, 1, 2].map((i) => bone(first, i).mul(share).toVar()) as any[]
        If(share.lessThan(0.999), () => {
          const second = int(byte(a.y, 3)).toVar()
          rows.forEach((r, i) => r.addAssign(bone(second, i).mul(share.oneMinus())))
        })
        const spin = read(int(SPIN_AT)).toVar()
        out.addAssign(spun(spin, vec3(rows[0].dot(from), rows[1].dot(from), rows[2].dot(from)).toVar()).mul(place.w))
        const flat: any = vec2(byte(a.z, 0), byte(a.z, 1)).div(127.5).sub(1).toVar()
        const up = flat.x.abs().add(flat.y.abs()).oneMinus().toVar()
        const fold = up.negate().max(0)
        const n = vec3(flat.x.sub(flat.x.sign().mul(fold)), up, flat.y.sub(flat.y.sign().mul(fold))).toVar()
        If(curl.greaterThan(0.001), () => {
          const c = curl.cos().toVar()
          const s = curl.sin().toVar()
          n.assign(vec3(n.x, n.y.mul(c).add(n.z.mul(s)), n.z.mul(c).sub(n.y.mul(s))))
        })
        normalLocal.assign(spun(spin, vec3(rows[0].xyz.dot(n), rows[1].xyz.dot(n), rows[2].xyz.dot(n)).toVar()).normalize())
        if (shadow) return
        const dye = read((min as any)(zone.mod(int(OWN_ZONES)), int(TONES - 1)).add(TONES_AT)).toVar()
        tone.assign(vec4(dye.xyz, byte(a.z, 3).div(255)))
        const kind = float(zone).sub(OWN_ZONES - 1).toVar()
        If(zone.greaterThanEqual(int(ARM)), () => {
          kind.assign(zone.equal(int(ARM)).select(float(2), float(9)))
          If(zone.greaterThanEqual(int(PAW)), () => {
            kind.assign(zone.greaterThan(int(SAG)).select(float(8), zone.lessThan(int(LIP)).and(zone.mod(int(2)).equal(int(1))).select(float(10), float(1))))
          })
        })
        bare.assign(vec4(still, kind))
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
    const base = tone.xyz.mul(min(bath.y, 1).mul(0.2).oneMinus()).toVar()
    ownGlow.assign(vec3(0))
    ownShade.assign(tone.w)
    If(bare.w.greaterThan(0.5), () => {
      own(base)
    })
    const wide = max(bath.y.sub(1), 0.045).toVar()
    If(bath.x.greaterThan(wide.mul(-1.4)), () => {
      base.assign(mix(base, vec3(0.05, 0.44, 0.47), smoothstep(0, wide.mul(4.4), bath.x).mul(0.4).add(0.45)))
      base.assign(mix(base, vec3(0.9), smoothstep(wide, wide.mul(0.62), bath.x.abs())))
      ownGlow.mulAssign(smoothstep(wide.mul(-1.4), wide.mul(1.4), bath.x).mul(0.6).oneMinus())
    })
    return vec4(base, 1)
  })() as any
  ;(material as any).maskNode = Fn(() => {
    const seen: any = positionView
    const share = seen.z.div(min(veil.z, -0.5)).max(0.05).toVar()
    const off = seen.xy.div(share).sub(veil.xy).toVar()
    const window = smoothstep(2.3, 4.2, vec2(off.x, max(off.y, off.y.mul(-3.2))).length()).oneMinus().mul(smoothstep(0.5, 0.74, share).oneMinus()).mul(smoothstep(-46, -26, veil.z))
    return (interleavedGradientNoise as any)((screenCoordinate as any).xy).lessThan(smoothstep(THIN, WHOLE, seen.length()).mul(window.mul(0.9).oneMinus()))
  })()
  ;(material as any).maskShadowNode = bool(true)
  material.aoNode = ownShade
  material.emissiveNode = Fn(() => {
    const edge: any = (normalView as any).dot(positionViewDirection).clamp(0, 1).oneMinus()
    const sheen: any = smoothstep(0.42, 0.96, edge).mul((normalWorld as any).y.mul(0.3).add(0.7)).mul(max(bath.z.negate(), 0))
    return tone.xyz.mul(max(bath.z, 0)).add(vec3(0.3, 0.2, 1).mul(sheen)).add(ownGlow)
  })() as any
  return material
}
