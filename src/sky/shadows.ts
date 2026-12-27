import { Matrix4, Object3D, ShadowBaseNode, Vector3, type DirectionalLight, type Material, type NodeFrame, type OrthographicCamera, type RenderTarget } from 'three/webgpu'
import { Fn, If, abs, float, lightShadowMatrix, max, positionWorld, shadow, smoothstep, vec4 } from 'three/tsl'
import { soften } from './soften'

const UP = new Vector3(0, 1, 0)
const DEPTH = 420
export const SHADE_ONLY = 2
const SWEEP = 20
const SLACK = 1.3

class Caster extends Object3D {
  target = new Object3D()
  shadow: any = null
  color = null
  intensity = 1
  isLight = false
}

export interface RingOptions {
  reach: number[]
  every: number[]
}

export class RingShadows extends (ShadowBaseNode as any) {
  focus = new Vector3()
  attenuation: any = null
  #rings: { caster: Caster; node: any; reach: number; every: number }[] = []
  #options: RingOptions
  #orientation = new Matrix4()
  #inverse = new Matrix4()
  #center = new Vector3()
  #direction = new Vector3()
  #last = new Vector3()
  #frame = 0
  declare light: DirectionalLight
  declare shadow: any

  static get type() {
    return 'RingShadows'
  }

  constructor(light: DirectionalLight, options: RingOptions, attenuation: any = null) {
    super(light)
    this.#options = options
    this.attenuation = attenuation
  }

  build(builder: any) {
    builder.addSequentialNode(this)
    return super.build(builder)
  }

  #prepare() {
    const { reach, every } = this.#options
    reach.forEach((size, i) => {
      const caster = new Caster()
      caster.castShadow = true
      const own = this.shadow.clone()
      own.autoUpdate = false
      own.needsUpdate = true
      const texel = (size * 2) / own.mapSize.width
      own.filterNode = soften(own.mapSize.width, i === 0 && reach.length > 1)
      own.bias = -0.00006 * (1 + i)
      own.normalBias = texel * SLACK
      Object.assign(own.camera, { left: -size, right: size, top: size, bottom: -size, near: 0.5, far: DEPTH * 2 })
      own.camera.updateProjectionMatrix()
      own.camera.layers.set(SHADE_ONLY)
      own.camera.userData.shade = { least: i ? 0.8 : 0 }
      caster.shadow = own
      this.#rings.push({ caster, node: (shadow as any)(caster, own), reach: size, every: every[i] ?? 1 })
    })
  }

  setup() {
    if (!this.#rings.length) this.#prepare()
    return (Fn as any)((builder: any) => {
      ;(this as any).setupShadowPosition(builder)
      const covered = float(0).toVar('ringCovered')
      const light = float(0).toVar('ringLight')
      for (const ring of this.#rings) {
        const local = (lightShadowMatrix as any)(ring.caster).mul(vec4(positionWorld, 1)).xyz
        const edge = max(abs(local.x.sub(0.5)), abs(local.y.sub(0.5))).mul(2)
        const weight = smoothstep(0.98, 0.86, edge).mul(covered.oneMinus()).toVar()
        If(weight.greaterThan(0.002), () => {
          light.addAssign(weight.mul(ring.node))
          covered.addAssign(weight)
        })
      }
      const result = light.add(covered.oneMinus())
      return this.attenuation ? result.mul(this.attenuation) : result
    })()
  }

  updateBefore(_frame: NodeFrame) {
    const { light } = this
    const parent = light.parent
    if (!parent || !this.#rings.length) return
    this.#direction.subVectors(light.target.position, light.position).normalize()
    const turned = this.#direction.distanceToSquared(this.#last) > 1e-7
    if (this.#frame++ % SWEEP === 0) this.sweep(parent)
    this.#rings.forEach((ring, i) => {
      const { caster } = ring
      if (!caster.parent) parent.add(caster, caster.target)
      const due = this.#frame % ring.every === i % ring.every
      if (!due && !(i === 0) && this.#frame > 4) return
      if (i > 0 && !turned && !due) return
      this.#orientation.lookAt(light.position, light.target.position, UP)
      this.#inverse.copy(this.#orientation).invert()
      const own = caster.shadow
      const texel = (ring.reach * 2) / own.mapSize.width
      this.#center.copy(this.focus).applyMatrix4(this.#inverse)
      this.#center.x = Math.floor(this.#center.x / texel) * texel
      this.#center.y = Math.floor(this.#center.y / texel) * texel
      this.#center.z += DEPTH
      this.#center.applyMatrix4(this.#orientation)
      caster.position.copy(this.#center)
      caster.target.position.copy(this.#center).add(this.#direction)
      caster.updateMatrixWorld()
      caster.target.updateMatrixWorld()
      own.needsUpdate = true
    })
    this.#last.copy(this.#direction)
  }

  stages(): { camera: OrthographicCamera; target: RenderTarget; dress: Material }[] {
    return this.#rings.filter(({ node }) => node.shadowMap).map(({ caster, node }) => ({ camera: caster.shadow.camera, target: node.shadowMap, dress: node.getShadowMaterial() }))
  }

  sweep(world: Object3D) {
    world.traverse((object: any) => {
      if (!object.isMesh) return
      if (object.castShadow) object.layers.enable(SHADE_ONLY)
      else object.layers.disable(SHADE_ONLY)
    })
  }

  only(mask = 1 << SHADE_ONLY) {
    for (const { caster } of this.#rings) caster.shadow.camera.layers.mask = mask
  }

  refresh() {
    this.#frame = 0
  }

  dispose() {
    for (const { caster, node } of this.#rings) {
      caster.parent?.remove(caster, caster.target)
      node.dispose()
    }
    this.#rings.length = 0
    super.dispose()
  }
}
