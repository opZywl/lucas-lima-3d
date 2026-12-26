import { Color, PhysicalLightingModel, MeshStandardNodeMaterial } from 'three/webgpu'
import { dot, float, normalView, positionViewDirection, pow, property, specularColor, specularColorBlended, specularF90, vec3 } from 'three/tsl'
import { shared } from '../core/uniforms'

export const glowColor = property('vec3', 'leafGlow') as any
export const duskShare = property('float', 'leafDusk') as any
export const uDusk = shared(new Color(0.3, 0.13, 0.72))
const LUMA = vec3(0.2126, 0.7152, 0.0722)

class LeafLighting extends (PhysicalLightingModel as any) {
  direct(input: any, builder: any) {
    super.direct(input, builder)
    const { lightDirection, lightColor, reflectedLight } = input
    const beam = lightDirection.add((normalView as any).mul(0.3)).normalize()
    const behind = pow(dot(positionViewDirection, beam.negate()).clamp(0, 1), 3)
    const through = behind.mul(0.7).add(dot(normalView, lightDirection).negate().clamp(0, 1).mul(0.22))
    reflectedLight.directDiffuse.addAssign(glowColor.mul(through).mul(lightColor).mul(float(1 / Math.PI)))
  }

  indirectDiffuse(builder: any) {
    super.indirectDiffuse(builder)
    const { ambientOcclusion, irradiance, reflectedLight } = builder.context
    const dim = (this as any).sunlit.clamp(0, 1).oneMinus()
    const dusk = (uDusk as any).mul(dot(glowColor, LUMA).sqrt()).mul(dim).mul(duskShare)
    reflectedLight.indirectDiffuse.addAssign(irradiance.mul(glowColor).mul(0.5 / Math.PI).add(dusk).mul(ambientOcclusion))
  }
}

export class LeafMaterial extends MeshStandardNodeMaterial {
  static get type() {
    return 'LeafMaterial'
  }

  setupSpecular() {
    const shine = vec3(0.032)
    ;(specularColor as any).assign(shine)
    ;(specularColorBlended as any).assign(shine)
    ;(specularF90 as any).assign(float(0.12))
  }

  setupLightingModel() {
    return new (LeafLighting as any)()
  }
}
