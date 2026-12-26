import { Color, LightingNode, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, PhysicalLightingModel, Vector2 } from 'three/webgpu'
import { attribute, cameraWorldMatrix, diffuseColor, diffuseContribution, dot, float, isolate, materialEnvIntensity, max, mix, normalView, normalWorld, positionViewDirection, pow, reflect, roughness, smoothstep, vec3, uniform } from 'three/tsl'
import { shared, uSunColor } from './uniforms'

export const uShadeLow = shared(new Color(0.2, 0.16, 0.5))
export const uShadeHigh = shared(new Color(0.3, 0.3, 0.6))
export const uCrease = shared(new Color(0.45, 0.32, 0.8))
export const uRim = shared(new Color(0.4, 0.4, 0.6))
export const uVivid = shared(1.3)
export const uLift = shared(0.82)
export const uEdge = shared(new Vector2(-0.06, 0.42))
export const uFill = shared(0.4)
export const uVeil = shared(0.4)

const LUMA = vec3(0.2126, 0.7152, 0.0722)

export const enliven = (tone: any) => {
  const grey: any = dot(tone, LUMA).max(0.0004).toVar()
  const lifted = pow(grey, uLift as any).toVar()
  return mix(vec3(lifted), tone.mul(lifted.div(grey)), uVivid as any).clamp(0, 0.96)
}

class GlossNode extends (LightingNode as any) {
  static get type() {
    return 'GlossNode'
  }

  constructor(environment: any) {
    super()
    this.environment = environment
  }

  setup(builder: any) {
    let ray: any = null
    const mirrored = {
      getUV: () => (ray ??= mix(reflect((positionViewDirection as any).negate(), normalView), normalView, pow(roughness as any, 4) as any).normalize().transformDirection(cameraWorldMatrix)),
      getTextureLevel: () => roughness
    }
    const radiance = (isolate as any)(this.environment.context(mirrored).mul(materialEnvIntensity))
    builder.context.radiance.addAssign(radiance)
    const { clearcoatRadiance } = builder.context.lightingModel
    if (clearcoatRadiance) clearcoatRadiance.addAssign(radiance)
  }
}

const gloss = () => smoothstep(0.66, 0.22, roughness as any)

export function installPaint() {
  const model = (PhysicalLightingModel as any).prototype
  if (model.painted) return
  model.painted = true
  const { start, direct, indirectSpecular } = model

  model.start = function (builder: any) {
    const tone = enliven(diffuseContribution).toVar()
    ;(diffuseContribution as any).assign(tone)
    ;(diffuseColor as any).rgb.assign(tone)
    this.sunlit = float(0).toVar()
    start.call(this, builder)
  }

  model.direct = function (input: any, builder: any) {
    const { lightDirection, lightColor, reflectedLight } = input
    const facing = dot(normalView, lightDirection)
    const lit = smoothstep((uEdge as any).x, (uEdge as any).y, facing)
    this.sunlit.addAssign(lit.mul(dot(lightColor, vec3(1)).div(dot(uSunColor as any, vec3(1)).max(0.001))))
    const shine = { directDiffuse: vec3(0).toVar(), directSpecular: vec3(0).toVar() }
    direct.call(this, { ...input, reflectedLight: shine }, builder)
    reflectedLight.directDiffuse.addAssign((diffuseContribution as any).mul(lightColor).mul(lit).mul(1 / Math.PI))
    reflectedLight.directSpecular.addAssign(shine.directSpecular.mul(gloss().mul(0.92).add(0.08)))
  }

  model.indirectDiffuse = function (builder: any) {
    const { ambientOcclusion, irradiance, reflectedLight } = builder.context
    const up = (normalWorld as any).y.mul(0.5).add(0.5).toVar()
    const sunlit = this.sunlit.clamp(0, 1).toVar()
    const shade = mix(uShadeLow as any, uShadeHigh as any, up.mul(up)).mul(mix(float(1), uFill as any, sunlit))
    const body = mix(diffuseContribution as any, vec3(dot(diffuseContribution as any, LUMA)), (uVeil as any).mul(sunlit.oneMinus()))
    const crease = mix(uCrease as any, vec3(1), ambientOcclusion)
    const edge = dot(normalView, positionViewDirection).clamp(0, 1).oneMinus()
    const rim = smoothstep(0.5, 0.95, edge).mul(smoothstep(0.97, 0.6, (normalWorld as any).y)).mul(up)
    const light = (uRim as any).mul(rim).mul(ambientOcclusion).add(irradiance.mul(ambientOcclusion).mul(1 / Math.PI))
    reflectedLight.indirectDiffuse.addAssign((diffuseContribution as any).mul(light).add(body.mul(shade.mul(crease))))
  }

  model.indirectSpecular = function (builder: any) {
    builder.context.radiance.mulAssign(gloss())
    indirectSpecular.call(this, builder)
  }

  const environment = function (this: any, builder: any) {
    const own = this.envNode ?? builder.environmentNode
    return own ? new (GlossNode as any)(own) : null
  }
  ;(MeshStandardNodeMaterial as any).prototype.setupEnvironment = environment
  ;(MeshPhysicalNodeMaterial as any).prototype.setupEnvironment = environment
}

export interface PaintOptions {
  color?: string | number
  rough?: number
  glow?: string | number
  power?: number
  tinted?: boolean
  shaded?: boolean
}

export function painted({ color = '#ffffff', rough = 0.85, glow, power = 1, tinted = false, shaded = false }: PaintOptions = {}) {
  const material = new MeshStandardNodeMaterial({ metalness: 0, roughness: rough })
  const base = uniform(new Color(color))
  const vertex = tinted || shaded ? (attribute as any)('color', 'vec4') : null
  material.colorNode = tinted ? vertex.rgb.mul(base) : base
  if (shaded) material.aoNode = vertex.a
  if (glow !== undefined) material.emissiveNode = (uniform(new Color(glow)) as any).mul(max(float(power), 0))
  return material
}
