import { DoubleSide, MeshStandardNodeMaterial, type DataTexture, type Texture, type Vector3 } from 'three/webgpu'
import { Fn, If, attribute, cos, float, int, ivec2, mix, normalLocal, normalMap, normalViewGeometry, positionLocal, positionPrevious, positionViewDirection, sin, texture, textureLoad, uniform, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { ROWS, strideOf } from './motion.ts'

export const WEAR = { beanie: 1, santa: 2, straw: 3, glasses: 4, scarf: 5, pack: 6, phone: 7, call: 8, photo: 9 } as const
export type Wear = keyof typeof WEAR
const HATS = [WEAR.beanie, WEAR.santa, WEAR.straw]

export const STATE = 4
export const FLOATS = (STATE * 2 + 1) * 4

const turnY = (v: any, angle: any) => {
  const c = cos(angle)
  const s = sin(angle)
  return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)))
}

const unpack = (value: any) => {
  const v = int(value)
  return vec3(float(v.bitAnd(255)), float(v.shiftRight(8).bitAnd(255)), float(v.shiftRight(16).bitAnd(255))).div(127.5)
}

export interface PersonLook {
  color: Texture
  normal: Texture
  bones: DataTexture
  boneCount: number
  head: Vector3
}

export function createPersonMaterial(look: PersonLook, influences: number) {
  const { bones, boneCount } = look
  const stride = strideOf(boneCount)
  const head = uniform(look.head)
  const joints: any = attribute('skinIndex', 'uvec4')
  const weights: any = attribute('skinWeight', 'vec4')
  const extra: any = attribute('extra', 'uvec4')
  const wear = int((attribute('dress', 'vec4') as any).w)
  const bit = (n: any) => wear.shiftRight(n).bitAnd(1)

  const load = (row: any, column: any) => textureLoad(bones, ivec2(column.add(row.shiftRight(10).mul(stride)), row.bitAnd(ROWS - 1)))

  const share: any[] = ['x', 'y', 'z', 'w'].slice(0, influences).map((k) => weights[k])
  const total = share.reduce((a, b) => a.add(b))

  const rowsOf = (pose: any) => {
    const first = int(pose.x)
    const second = int(pose.y)
    const out = [vec4(0).toVar(), vec4(0).toVar(), vec4(0).toVar()]
    ;['x', 'y', 'z', 'w'].slice(0, influences).forEach((k, i) => {
      const column = int(joints[k]).mul(3).toVar()
      const w = share[i].div(total).toVar()
      out.forEach((row, r) => {
        const at = column.add(r)
        row.addAssign(mix(load(first, at), load(second, at), pose.z).mul(w))
      })
    })
    return out
  }

  const pivotOf = (pose: any) => mix(load(int(pose.x), int(boneCount * 3)), load(int(pose.y), int(boneCount * 3)), pose.z).xyz

  const attention = float(extra.w).div(255)
  const upper = attention.mul(8).saturate()

  const solve = (state: string, position: any, normal: any | null) => {
    const place: any = attribute(`place${state}`, 'vec4')
    const poseA: any = attribute(`poseA${state}`, 'vec4')
    const poseB: any = attribute(`poseB${state}`, 'vec4')
    const gaze: any = attribute(`gaze${state}`, 'vec4')
    const rows = rowsOf(poseA)
    const pivot = pivotOf(poseA).toVar()
    const amount = poseA.w.mul(mix(1, upper, poseB.w)).toVar()
    If(poseA.w.greaterThan(0.001), () => {
      const other = rowsOf(poseB)
      rows.forEach((row, i) => row.assign(mix(row, other[i], amount)))
      pivot.assign(mix(pivot, pivotOf(poseB), poseA.w))
    })
    const p4 = vec4(position, 1)
    const p = vec3(rows[0].dot(p4), rows[1].dot(p4), rows[2].dot(p4)).toVar()
    const n = normal ? vec3(rows[0].xyz.dot(normal), rows[1].xyz.dot(normal), rows[2].xyz.dot(normal)).toVar() : null
    If(gaze.x.abs().add(gaze.y.abs()).greaterThan(0.002), () => {
      const w = attention
      const yaw = gaze.x.mul(w)
      const pitch = gaze.y.mul(w.sub(0.4).max(0).div(0.6))
      const bend = (v: any) => {
        const a = turnY(v, yaw).toVar()
        const side = turnY(vec3(1, 0, 0), gaze.x)
        return a.mul(cos(pitch)).add(side.cross(a).mul(sin(pitch))).add(side.mul(side.dot(a)).mul(float(1).sub(cos(pitch))))
      }
      p.assign(bend(p.sub(pivot)).add(pivot))
      if (n) n.assign(bend(n))
    })
    const out = turnY(p.mul(gaze.z), place.w).add(place.xyz)
    return { position: out, normal: n ? turnY(n, place.w).normalize() : null }
  }

  const material = new MeshStandardNodeMaterial()
  material.side = DoubleSide
  material.alphaTest = 0.5
  material.metalness = 0

  material.positionNode = Fn((builder: any) => {
    const kind = int(extra.y)
    const shown = kind.equal(0).or(bit(kind).equal(1))
    const hat = HATS.reduce((sum: any, n) => sum.add(bit(n)), int(0)).greaterThan(0)
    const shrink = float(extra.z).div(255).mul(hat.select(1, 0))
    const rest = mix(positionLocal, head, shrink).toVar()
    const now = solve('', rest, normalLocal)
    if (builder.needsPreviousData?.()) positionPrevious.assign(solve('0', rest, null).position)
    normalLocal.assign(now.normal!)
    return shown.select(now.position, (attribute('place', 'vec4') as any).xyz)
  })() as any

  const zone = int(extra.x)
  const dress: any = attribute('dress', 'vec4')
  const tint: any = varying(zone.equal(1).select(unpack(dress.x), zone.equal(2).select(unpack(dress.y), zone.equal(3).select(unpack(dress.z), vec3(1)))), 'v_personTint')
  const map = texture(look.color, uv())
  const relief = texture(look.normal, uv())
  const slope = relief.xy.mul(2).sub(1)
  material.colorNode = vec4(map.rgb.mul(tint), relief.z)
  material.roughnessNode = map.a
  const strand: any = varying(zone.equal(4).select(float(1), float(0)), 'v_personStrand')
  const lean = normalViewGeometry.add(positionViewDirection.mul(float(0.4).sub(normalViewGeometry.dot(positionViewDirection)).max(0))).normalize()
  material.normalNode = strand.greaterThan(0.5).select(lean, normalMap(vec3(relief.xy, slope.dot(slope).oneMinus().max(0.01).sqrt().mul(0.5).add(0.5)), vec2(1, 1)))
  return material
}
