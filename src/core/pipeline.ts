import * as THREE from 'three/webgpu'
import { Fn, builtinAOContext, clamp, dot, exp, float, fract, length, max, mix, mrt, normalize, output, pass, pow, renderOutput, screenUV, sin, smoothstep, uniform, vec2, vec3, vec4, velocity } from 'three/tsl'
import { traa } from 'three/addons/tsl/display/TRAANode.js'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { fxaa } from 'three/addons/tsl/display/FXAANode.js'
import type { Sky } from '../sky/sky'
import type { WorldMaps } from '../terrain/maps'
import type { Quality } from '../types'
import { uSunColor, uSunDirection, uTime } from './uniforms'

export class Pipeline {
  readonly #renderer: THREE.WebGPURenderer
  readonly #pipeline: THREE.RenderPipeline
  readonly #camera: THREE.PerspectiveCamera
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
  readonly #vignette = uniform(0.2)
  readonly #bloomPower = uniform(0.2)
  readonly fade = uniform(1)
  readonly scenePass: any

  constructor(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, quality: Quality, sky: Sky, maps: WorldMaps) {
    this.#renderer = renderer
    this.#camera = camera
    this.#sky = sky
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
      lit = vec4(beauty.rgb.mul(mix(float(1), shade, 0.85)), beauty.a)
    }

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
      const veil = float(1).sub(exp(amount.negate())).mul(z.lessThan(0.99999).select(1, 0)).toVar()
      const horizon = normalize(vec3(direction.x, max(direction.y, 0.015), direction.z))
      const facing = max(dot(direction, uSunDirection), 0)
      const air = sky.radiance(horizon, 6).mul(this.#hazeTint as any).add((uSunColor as any).mul(pow(facing, 9)).mul(this.#glow).mul(0.16))
      return vec4(mix(lit.rgb, air, clamp(veil, 0, 0.985)), 1)
    })()

    let resolved: any = fogged
    if (quality.taa) {
      const node: any = (traa as any)(fogged, depth, scenePass.getTextureNode('velocity'), camera)
      node.useSubpixelCorrection = true
      resolved = node
    }
    let final: any = resolved
    if (quality.bloom) {
      const shine: any = (bloom as any)(resolved, 1, 0.62, 1.05)
      final = vec4(resolved.rgb.add(shine.rgb.mul(this.#bloomPower)), 1)
    }
    const display = (renderOutput as any)(final, THREE.AgXToneMapping, THREE.SRGBColorSpace)
    const graded = (Fn as any)(() => {
      const base = display.rgb.toVar()
      const grey = dot(base, vec3(0.2126, 0.7152, 0.0722))
      const colour = mix(vec3(grey), base, this.#saturation).mul(this.#tint as any)
      const punchy = colour.sub(0.5).mul(this.#contrast).add(0.5)
      const reach = length(screenUV.sub(0.5).mul(vec2(1.05, 1.2)))
      const shaded = punchy.mul(float(1).sub(smoothstep(0.35, 0.95, reach).mul(this.#vignette)))
      const grain = fract(sin(dot(screenUV.mul(vec2(1920, 1080)).add(fract(uTime).mul(61)), vec2(12.9898, 78.233))).mul(43758.5453)).sub(0.5).mul(0.018)
      return vec4(clamp(shaded.add(grain), 0, 1).mul(this.fade), 1)
    })()
    this.#pipeline = new THREE.RenderPipeline(renderer)
    this.#pipeline.outputColorTransform = false
    this.#pipeline.outputNode = quality.taa ? graded : (fxaa as any)(graded)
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
    this.#renderer.toneMappingExposure = mood.exposure
  }

  render() {
    const camera = this.#camera
    camera.updateMatrixWorld()
    this.#world.value.copy(camera.matrixWorld)
    this.#unproject.value.copy(camera.projectionMatrixInverse)
    this.#eye.value.setFromMatrixPosition(camera.matrixWorld)
    this.#pipeline.render()
  }

  set hazeFloor(value: number) {
    this.#hazeFloor.value = value
  }

  dispose() {
    this.#pipeline.dispose()
  }
}
