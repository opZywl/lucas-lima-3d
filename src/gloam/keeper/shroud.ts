import { BufferAttribute, type Texture } from 'three/webgpu'
import { Fn, attribute, bool, float, mix, positionGeometry, step, texture, varying, vec3 } from 'three/tsl'
import { TAU } from '../../wings/math.ts'
import { Skin } from '../draw/hide.ts'
import type { Cast, Hide } from '../pack.ts'
import type { Bones } from '../skin/bones.ts'
import { eased, edges, hidden, lamplight, starry, type Cloaking } from './veil.ts'

const TALL = 1.86
const LANTERN = 1
const CLOTH = 3

function patches({ position, tie }: Hide, bones: Bones) {
  const hood = bones.at('hood')
  const tip = bones.at('tip')
  const out = new Float32Array((position.length / 3) * 2)
  for (let i = 0; i < out.length / 2; i++) {
    if (tie[i * 4 + 3] !== CLOTH) continue
    const x = position[i * 3]
    const y = position[i * 3 + 1]
    const z = position[i * 3 + 2]
    if (tie[i * 4] === hood || tie[i * 4] === tip) {
      out[i * 2] = 0.8 + Math.atan2(x, y - 1.47) * 0.1071
      out[i * 2 + 1] = 0.7 + (z + 0.2) * 0.645
      continue
    }
    const a = Math.atan2(x, -z)
    out[i * 2] = 0.5425 + ((a < 0 ? a + TAU : a) - Math.PI) * 0.0893
    out[i * 2 + 1] = 0.67 - (1.14 - y) * 0.645
  }
  return out
}

export class Shroud extends Skin {
  constructor(cast: Cast, hide: Hide, bones: Bones, cloak: Texture, cloaking: Cloaking) {
    super('keeper', cast, hide, bones, { rough: 0.88, grain: 0.03, rim: 0 })
    const { geometry } = this.mesh
    geometry.setAttribute('knit', new BufferAttribute(patches(hide, bones), 2))
    const material: any = this.mesh.material
    const seat: any = varying(positionGeometry as any, 'v_keeper_seat')
    const kind: any = varying((attribute('tie', 'vec4') as any).w, 'v_keeper_kind')
    const knit: any = varying(attribute('knit', 'vec2') as any, 'v_keeper_knit')
    const shine: any = varying((attribute('lit', 'vec2') as any).x, 'v_keeper_lit')
    const own: any = (attribute('color', 'vec4') as any).rgb
    const lantern: any = (step as any)(0.5, kind).mul((step as any)(kind, LANTERN + 0.5))
    const lining: any = (step as any)(1.5, kind).mul((step as any)(kind, 2.5))
    const cloth: any = (step as any)(2.5, kind)
    const state = hidden(cloaking, seat.y.div(TALL).clamp(0, 1), seat)
    const always: any = lantern.greaterThan(0.5).toVar()
    const shown: any = state.seen.or(always)
    const base: any = mix(own, (texture(cloak, knit) as any).rgb, cloth)
    material.maskNode = state.mask.or(always)
    material.maskShadowNode = bool(true)
    material.colorNode = base.mul(shown.select(float(1).sub(lining), float(0)))
    material.outputNode = eased(lantern.oneMinus().mul(lining.oneMinus()))
    material.emissiveNode = Fn(() => {
      const { seam, ghost } = edges(state)
      const warm: any = lamplight(cloaking, base).mul(lantern.oneMinus()).mul(lining.oneMinus())
      const live: any = warm.add(starry(cloaking).mul(lining)).add(own.mul(shine).mul(this.eyes as any)).add(seam.mul(lantern.oneMinus()))
      return live.mul(shown.select(float(1), float(0))).add(ghost.mul(always.select(vec3(0), vec3(1))))
    })() as any
  }
}
