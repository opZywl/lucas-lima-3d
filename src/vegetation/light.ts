import { PhysicalLightingModel, MeshStandardNodeMaterial } from 'three/webgpu'
import { diffuseColor, dot, float, mix, normalView, positionViewDirection, pow, property, specularColor, specularColorBlended, specularF90, vec3 } from 'three/tsl'

export const glowColor = property('vec3', 'leafGlow') as any

export const throughLeaf = (tone: any, tint: any) => {
  const high = tone.r.max(tone.g).max(tone.b)
  const low = tone.r.min(tone.g).min(tone.b)
  return tone.mul((mix as any)(vec3(0.8), tint, high.sub(low).div(high.max(0.001)).mul(1.6).clamp(0, 1)))
}

class LeafLighting extends (PhysicalLightingModel as any) {
  direct(input: any, builder: any) {
    super.direct(input, builder)
    const { lightDirection, lightColor, reflectedLight } = input
    const facing = dot(normalView, lightDirection).toVar()
    const plain = facing.clamp(0, 1)
    const soft = facing.add(0.42).div(1.42).clamp(0, 1)
    const wrapped = soft.mul(soft).max(plain).sub(plain).mul(0.75)
    const beam = lightDirection.add((normalView as any).mul(0.3)).normalize()
    const behind = pow(dot(positionViewDirection, beam.negate()).clamp(0, 1), 3.5)
    const through = behind.mul(1.15).add(facing.negate().clamp(0, 1).mul(0.24)).add(0.05)
    const lit = (diffuseColor as any).rgb.mul(wrapped).add(glowColor.mul(through))
    reflectedLight.directDiffuse.addAssign(lit.mul(lightColor).mul(float(1 / Math.PI)))
  }

  indirectDiffuse(builder: any) {
    super.indirectDiffuse(builder)
    const { ambientOcclusion, irradiance, reflectedLight } = builder.context
    reflectedLight.indirectDiffuse.addAssign(irradiance.mul(glowColor).mul(ambientOcclusion).mul(0.5 / Math.PI))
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
