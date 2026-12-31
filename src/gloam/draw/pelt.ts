import { Color } from 'three/webgpu'
import { Fn, attribute, bool, dot, float, mix, normalFlat, normalView, normalViewGeometry, normalWorld, positionGeometry, positionViewDirection, sin, smoothstep, uniform, varying, vec3 } from 'three/tsl'
import { uTime } from '../../core/uniforms.ts'
import type { Cast, Hide } from '../pack.ts'
import type { Bones } from '../skin/bones.ts'
import { Skin } from './hide.ts'

const FACET = 0.72
const HOT = '#e6f7ff'
const COLD = '#5f9dff'
const EDGE = '#86a8ff'
const HAZE = '#4f74d8'
const MOON = '#9db8ff'

export class Pelt extends Skin {
  readonly veil = uniform(1)

  constructor(name: string, cast: Cast, hide: Hide, bones: Bones) {
    super(name, cast, hide, bones, { rough: 0.9, grain: 0.05 })
    const material: any = this.mesh.material
    const at: any = positionGeometry
    const time: any = uTime
    const tone: any = attribute('color', 'vec4')
    const seat: any = varying(at, `v_pelt_seat_${name}`)
    const shine: any = varying(attribute('lit', 'vec2') as any, `v_pelt_lit_${name}`)
    const thin: any = varying((smoothstep as any)(2.5, 4.5, at.z).mul(0.62), `v_pelt_thin_${name}`)
    const wisp: any = Fn(() => {
      const q: any = seat.mul(vec3(2.6, 2.1, 1.8)).add(vec3(0, time.mul(-0.55), time.mul(-1.15))).toVar()
      const a: any = (sin as any)(q.x.mul(1.7).add((sin as any)(q.y.mul(1.9).add(q.z)).mul(1.4))).toVar()
      const b: any = (sin as any)(q.z.mul(2.3).add((sin as any)(q.x.mul(2.1).sub(q.y.mul(1.3))).mul(1.3)))
      const c: any = (sin as any)(q.y.mul(4.7).add(q.z.mul(3.1)).add(a.mul(1.7)))
      return a.mul(b).mul(0.31).add(c.mul(0.17)).add(0.5)
    })()
    const left: any = wisp.toVar()
    const fog: any = thin.add((this.veil as any).mul(1.16)).mul(shine.x.clamp(0, 1).mul(0.32).oneMinus()).toVar()
    material.maskNode = left.greaterThan(fog)
    material.maskShadowNode = bool(true)
    material.normalNode = (mix(normalViewGeometry as any, normalFlat as any, FACET) as any).normalize()
    material.emissiveNode = Fn(() => {
      const wave: any = (sin as any)(time.mul(0.8).add(seat.z.mul(1.6)).sub(seat.y.mul(1.1))).mul(0.5).add(0.5)
      const crack = mix(vec3(new Color(COLD) as any), vec3(new Color(HOT) as any), wave.mul(0.7).add((this.heat as any).mul(0.25)).clamp(0, 1)).mul(shine.y).mul(this.heat as any)
      const facing: any = dot(normalView, positionViewDirection).clamp(0, 1).oneMinus().toVar()
      const above: any = (normalWorld as any).y.mul(0.5).add(0.5)
      const rim = vec3(new Color(EDGE) as any).mul(facing.max(0).pow(2.4).mul(above.mul(0.5).add(0.1)).mul(tone.a).mul((this.moon as any).mul(1.8).add(1)))
      const silver = tone.rgb.mul(vec3(new Color(MOON) as any)).mul(above.max(0).pow(1.6).mul(tone.a).mul((this.moon as any).mul(2.2).add(1.5)))
      const burn: any = (smoothstep as any)(0.17, 0, left.sub(fog)).mul((smoothstep as any)(0.03, 0.2, fog))
      const haze = vec3(new Color(HAZE) as any).mul(burn).mul(float(0.55))
      return tone.rgb.mul(shine.x).mul(this.eyes as any).add(crack).add(rim).add(silver).add(haze)
    })() as any
  }
}
