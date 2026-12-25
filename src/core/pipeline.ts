import * as THREE from 'three/webgpu'
import { Fn, builtinAOContext, clamp, dot, exp, float, length, max, min, mix, mrt, normalize, output, pass, pow, rtt, sRGBTransferOETF, screenUV, smoothstep, uniform, uv, vec2, vec3, vec4, velocity } from 'three/tsl'
import { traa } from 'three/addons/tsl/display/TRAANode.js'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { fxaa } from 'three/addons/tsl/display/FXAANode.js'
import type { Sky } from '../sky/sky'
import type { WorldMaps } from '../terrain/maps'
import type { Quality } from '../types'
import { CalmPrograms } from './calm'
import { uCrease } from './paint'
import { uSunColor, uSunDirection } from './uniforms'

const sight = new THREE.Vector3()
const KNEE = 0.78

export class Pipeline {
  readonly #renderer: THREE.WebGPURenderer
  readonly #pipeline: THREE.RenderPipeline
  readonly #camera: THREE.PerspectiveCamera
  readonly #scene: THREE.Scene
  readonly #sky: Sky
  readonly #world = uniform(new THREE.Matrix4())
  readonly #unproject = uniform(new THREE.Matrix4())
  readonly #eye = uniform(new THREE.Vector3())
  readonly #haze = uniform(0.002)
  readonly #hazeHeight = uniform(60)
  readonly #hazeTint = uniform(new THREE.Vector3(1, 1, 1))
  readonly #hazeFloor = uniform(0)
  readonly #glow = uniform(0.3)
  readonly #saturation = uniform(1)
  readonly #contrast = uniform(1)
  readonly #tint = uniform(new THREE.Vector3(1, 1, 1))
  readonly #exposure = uniform(1)
  readonly #vignette = uniform(0.2)
  readonly #bloomPower = uniform(0.2)
  readonly #glare = uniform(5)
  readonly #shaft = uniform(0)
  readonly #sunSpot = uniform(new THREE.Vector2(0.5, 0.5))
  readonly #aspect = uniform(1.6)
  readonly #aim = new THREE.Vector3()
  readonly #calm: CalmPrograms
  readonly fade = uniform(1)
  readonly scenePass: any

  constructor(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, quality: Quality, sky: Sky, maps: WorldMaps) {
    this.#renderer = renderer
    this.#camera = camera
    this.#scene = scene
    this.#sky = sky
    this.#calm = new CalmPrograms(renderer)
    const scenePass: any = pass(scene, camera, { samples: 0 } as any)
    this.scenePass = scenePass
    if (quality.taa) {
      scenePass.setMRT((mrt as any)({ output, velocity }))
      const motion = scenePass.getTexture('velocity')
      motion.format = THREE.RGFormat
    }
    scenePass.contextNode = (builtinAOContext as any)((maps.ambient as any)())
    const beauty = scenePass.getTextureNode('output')
    const depth = scenePass.getTextureNode('depth')

    let lit: any = beauty
    if (quality.ao) {
      const occlusion: any = (ao as any)(depth, null, camera)
      occlusion.resolutionScale = 0.5
      occlusion.radius.value = 1.1
      occlusion.thickness.value = 1.4
      occlusion.samples.value = quality.tier === 'ultra' ? 16 : 10
      occlusion.useTemporalFiltering = quality.taa
      const shade = occlusion.getTextureNode().sample(screenUV).r
      lit = vec4(beauty.rgb.mul(mix(mix(uCrease as any, vec3(1), 0.35), vec3(1), shade)), beauty.a)
    }

    const shafts = quality.tier === 'low' ? null : this.#rays(beauty, depth)

    const fogged = (Fn as any)(() => {
      const z = depth.sample(screenUV).r
      const ndc = vec4(screenUV.x.mul(2).sub(1), screenUV.y.oneMinus().mul(2).sub(1), quality.webgpu ? z : z.mul(2).sub(1), 1)
      const view = this.#unproject.mul(ndc)
      const point = this.#world.mul(vec4(view.xyz.div(view.w), 1)).xyz.toVar()
      const ray = point.sub(this.#eye).toVar()
      const distance = length(ray).toVar()
      const direction = ray.div(max(distance, 0.001)).toVar()
      const scale = this.#hazeHeight
      const low = this.#eye.y.sub(this.#hazeFloor).max(0).div(scale)
      const climb = direction.y.mul(distance).div(scale).clamp(-8, 8).toVar()
      const steady = climb.abs().lessThan(0.01).select(float(0.01), climb).toVar()
      const spread = float(1).sub(exp(steady.negate())).div(steady)
      const amount = exp(low.negate()).mul(spread.max(0)).mul(distance).mul(this.#haze)
      const veil = float(1).sub(exp(amount.negate())).mul(z.lessThan(1).select(1, 0)).toVar()
      const horizon = normalize(vec3(direction.x, max(direction.y, 0.015), direction.z))
      const facing = max(dot(direction, uSunDirection), 0)
      const air = sky.radiance(horizon, 6).mul(this.#hazeTint as any).add((uSunColor as any).mul(pow(facing, 9)).mul(this.#glow).mul(0.16))
      const misty = mix(lit.rgb, air, clamp(veil, 0, 0.985)).toVar()
      if (shafts) misty.addAssign(shafts.sample(screenUV).rgb.mul(this.#shaft).mul(mix(float(0.3), float(1), smoothstep(8, 260, distance))))
      return vec4(misty, 1)
    })()

    let resolved: any = fogged
    if (quality.taa) {
      const node: any = (traa as any)(fogged, depth, scenePass.getTextureNode('velocity'), camera)
      node.useSubpixelCorrection = true
      resolved = node
    }
    let final: any = resolved
    if (quality.bloom) {
      const strongest = max(resolved.r, max(resolved.g, resolved.b))
      const shine: any = (bloom as any)(vec4(resolved.rgb.mul(min(this.#glare.div(max(strongest, 0.001)), 1)), 1), 1, 0.62, 1.05)
      final = vec4(resolved.rgb.add(shine.rgb.mul(this.#bloomPower)), 1)
    }
    const graded = (Fn as any)(() => {
      const open = final.rgb.max(0).mul(this.#exposure).toVar()
      const grey: any = dot(open, vec3(0.2126, 0.7152, 0.0722)).toVar()
      open.assign(mix(vec3(grey), open, this.#saturation).max(0).mul(this.#tint as any))
      const peak = max(open.r, max(open.g, open.b)).toVar()
      const over = peak.sub(KNEE).max(0)
      const held = min(peak, KNEE).add(over.div(over.div(1 - KNEE).add(1)))
      const mapped: any = open.mul(held.div(max(peak, 0.0001)))
      const faded: any = mix(mapped, (vec3 as any)(held), over.div(over.add(2.2)).mul(0.8))
      const shown = (sRGBTransferOETF as any)(faded).toVar()
      const punchy: any = shown.sub(0.5).mul(this.#contrast).add(0.5)
      const reach = length(screenUV.sub(0.5).mul(vec2(1.05, 1.2)))
      const corner = smoothstep(0.38, 0.95, reach).mul(this.#vignette)
      const shaded: any = punchy.mul((mix as any)(vec3(1), (mix as any)(uCrease, vec3(1), 0.25), corner))
      return (vec4 as any)(clamp(shaded, 0, 1).mul(this.fade), 1)
    })()
    this.#pipeline = new THREE.RenderPipeline(renderer)
    this.#pipeline.outputColorTransform = false
    this.#pipeline.outputNode = quality.taa ? graded : (fxaa as any)(graded)
  }

  #rays(beauty: any, depth: any) {
    const scale = { type: THREE.HalfFloatType, resolutionScale: 0.25, depthBuffer: false }
    const mask = (rtt as any)(
      (Fn as any)(() => {
        const open = depth.sample(uv()).r.greaterThanEqual(1).select(1, 0)
        const gap = uv().sub(this.#sunSpot).mul(vec2(this.#aspect, 1))
        const near = smoothstep(0.85, 0, length(gap))
        return vec4(min(beauty.sample(uv()).rgb, vec3(3.2)).mul(near.mul(near)).mul(open), 1)
      })(),
      null,
      null,
      scale
    )
    const smear = (source: any, stride: number, taps: number, decay: number) =>
      (rtt as any)(
        (Fn as any)(() => {
          const step = this.#sunSpot.sub(uv()).mul(0.9 * stride).toVar()
          const start = uv()
          const sum = vec3(0).toVar()
          let total = 0
          for (let k = 0; k < taps; k++) {
            const weight = decay ** k
            total += weight
            sum.addAssign(source.sample(clamp(start.add(step.mul(k)), 0.001, 0.999)).rgb.mul(weight))
          }
          return vec4(sum.div(total), 1)
        })(),
        null,
        null,
        scale
      )
    return smear(smear(smear(mask, 1 / 216, 6, 1), 1 / 36, 6, 1), 1 / 6, 6, 0.8)
  }

  #aimRays(strength: number) {
    const camera = this.#camera
    const aim = this.#aim.copy(uSunDirection.value).multiplyScalar(2000).add(this.#eye.value).project(camera)
    camera.getWorldDirection(sight)
    const ahead = sight.dot(uSunDirection.value)
    const outside = Math.max(Math.abs(aim.x), Math.abs(aim.y))
    this.#sunSpot.value.set(aim.x * 0.5 + 0.5, 0.5 - aim.y * 0.5)
    this.#aspect.value = camera.aspect
    this.#shaft.value = ahead > 0.05 ? strength * THREE.MathUtils.smoothstep(ahead, 0.05, 0.5) * (1 - THREE.MathUtils.smoothstep(outside, 1.1, 2)) : 0
  }

  sync() {
    const { mood } = this.#sky
    this.#haze.value = mood.haze
    this.#hazeHeight.value = mood.hazeHeight
    this.#hazeTint.value.fromArray(mood.hazeTint)
    this.#glow.value = mood.glow
    this.#saturation.value = mood.saturation
    this.#contrast.value = mood.contrast
    this.#tint.value.fromArray(mood.tint)
    this.#vignette.value = mood.vignette
    this.#bloomPower.value = mood.bloom
    this.#glare.value = mood.glare
    this.#exposure.value = mood.exposure
  }

  render() {
    const camera = this.#camera
    camera.updateMatrixWorld()
    this.#world.value.copy(camera.matrixWorld)
    this.#unproject.value.copy(camera.projectionMatrixInverse)
    this.#eye.value.setFromMatrixPosition(camera.matrixWorld)
    this.#aimRays(this.#sky.mood.shafts)
    this.#calm.active = true
    this.#pipeline.render()
    this.#calm.active = false
  }

  settled() {
    return this.#calm.settled()
  }

  async compile(object: THREE.Object3D) {
    const renderer = this.#renderer as any
    const scenePass = this.scenePass
    const hidden: THREE.Object3D[] = []
    object.traverse((child) => {
      if (!child.frustumCulled) return
      hidden.push(child)
      child.frustumCulled = false
    })
    const target = renderer.getRenderTarget()
    const mrtNode = renderer.getMRT()
    const context = renderer.contextNode
    scenePass._setupRenderTarget(renderer)
    renderer.setRenderTarget(scenePass.renderTarget)
    renderer.setMRT(scenePass._mrt)
    if (scenePass.contextNode !== null) renderer.contextNode = scenePass._getContextNode(renderer)
    const job = renderer.compileAsync(object, this.#camera, this.#scene)
    renderer.setRenderTarget(target)
    renderer.setMRT(mrtNode)
    renderer.contextNode = context
    for (const child of hidden) child.frustumCulled = true
    await job
  }

  set hazeFloor(value: number) {
    this.#hazeFloor.value = value
  }

  dispose() {
    this.#pipeline.dispose()
  }
}
