import * as THREE from 'three/webgpu'
import { Fn, builtinAOContext, clamp, dot, length, max, min, mix, pass, sRGBTransferOETF, screenUV, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { fxaa } from 'three/addons/tsl/display/FXAANode.js'
import { ALONE, ALONE_SHADE, Wave } from '../opening/wave'
import type { RingShadows } from '../sky/shadows'
import type { Sky } from '../sky/sky'
import type { WorldMaps } from '../terrain/maps'
import type { Quality } from '../types'
import { CalmPrograms } from './calm'
import { Halo } from './halo'
import { Haze } from './haze'
import { release } from './held'
import { uCrease } from './paint'
import { uOrbDirection } from './uniforms'
import { Warmer, type Stage } from './warm'

const sight = new THREE.Vector3()
const KNEE = 0.78
const SCENE_DEPTH = 1
const SHADE_DEPTH = 2

export class Pipeline {
  readonly #renderer: THREE.WebGPURenderer
  readonly #pipeline: THREE.RenderPipeline
  readonly #camera: THREE.PerspectiveCamera
  readonly #sky: Sky
  readonly #haze: Haze
  readonly #saturation = uniform(1)
  readonly #contrast = uniform(1)
  readonly #tint = uniform(new THREE.Vector3(1, 1, 1))
  readonly #exposure = uniform(1)
  readonly #vignette = uniform(0.2)
  readonly #halo: Halo
  readonly #warmth = uniform(new THREE.Color(1, 1, 1))
  readonly #aim = new THREE.Vector3()
  readonly #calm: CalmPrograms
  readonly #warmer: Warmer
  readonly #shadows: RingShadows
  readonly wave = new Wave()
  readonly scenePass: any
  before: ((renderer: THREE.WebGPURenderer, camera: THREE.PerspectiveCamera) => void) | null = null
  #rehearsal: { frames: number; done: () => void } | null = null

  constructor(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, quality: Quality, sky: Sky, maps: WorldMaps, shadows: RingShadows) {
    this.#renderer = renderer
    this.#camera = camera
    this.#sky = sky
    this.#shadows = shadows
    this.#calm = new CalmPrograms(renderer)
    this.#warmer = new Warmer(renderer, scene)
    this.#haze = new Haze(sky)
    ;(scene as any).fogNode = this.#haze.node
    const scenePass: any = pass(scene, camera, { samples: quality.samples } as any)
    this.scenePass = scenePass
    scenePass.contextNode = (builtinAOContext as any)((maps.ambient as any)())
    const beauty = scenePass.getTextureNode('output')
    const depth = scenePass.getTextureNode('depth')
    this.#halo = new Halo(beauty, quality.tier !== 'low')
    const graded = (Fn as any)(() => {
      const seen = release(beauty.rgb.max(0).toVar()).toVar()
      const open = this.#halo.over(seen, this.#warmth).mul(this.#exposure).toVar()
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
      return (vec4 as any)(this.wave.over(clamp(shaded, 0, 1), beauty, depth), 1)
    })()
    this.#pipeline = new THREE.RenderPipeline(renderer)
    this.#pipeline.outputColorTransform = false
    this.#pipeline.outputNode = quality.samples ? graded : (fxaa as any)(graded)
  }

  #aimRays(strength: number) {
    const camera = this.#camera
    const aim = this.#aim.copy(uOrbDirection.value).multiplyScalar(2000).add(camera.position).project(camera)
    camera.getWorldDirection(sight)
    const ahead = sight.dot(uOrbDirection.value)
    const outside = Math.max(Math.abs(aim.x), Math.abs(aim.y))
    const { spot, aspect, shaft } = this.#halo
    spot.value.set(aim.x * 0.5 + 0.5, 0.5 - aim.y * 0.5)
    aspect.value = camera.aspect
    shaft.value = ahead > 0.05 ? strength * THREE.MathUtils.smoothstep(ahead, 0.05, 0.5) * (1 - THREE.MathUtils.smoothstep(outside, 1.1, 2)) : 0
  }

  sync() {
    const { mood } = this.#sky
    this.#haze.sync()
    this.#saturation.value = mood.saturation
    this.#contrast.value = mood.contrast
    this.#tint.value.fromArray(mood.tint)
    this.#vignette.value = mood.vignette
    this.#halo.power.value = mood.bloom
    this.#halo.glare.value = mood.glare
    this.#warmth.value.copy(this.#sky.sunColor)
    this.#exposure.value = mood.exposure
  }

  rehearse(frames = 5) {
    return new Promise<void>((done) => {
      this.#rehearsal = { frames, done }
    }).then(() => this.settled())
  }

  render() {
    const camera = this.#camera
    camera.updateMatrixWorld()
    this.wave.sync(camera)
    this.#aimRays(this.#sky.mood.shafts)
    this.#halo.sync()
    const { alone } = this.wave
    const { mask } = camera.layers
    const rehearsal = this.#rehearsal
    this.#calm.active = true
    if (!alone) this.before?.(this.#renderer, camera)
    if (rehearsal) {
      this.#pipeline.render()
      ;(this.#renderer as any)._nodes.nodeFrame.update()
    }
    if (alone) camera.layers.mask = ALONE
    if (alone) this.#shadows.only(ALONE_SHADE)
    if (alone || !rehearsal) this.#pipeline.render()
    this.#calm.active = false
    camera.layers.mask = mask
    if (alone) this.#shadows.only()
    if (!rehearsal || --rehearsal.frames > 0) return
    this.#rehearsal = null
    rehearsal.done()
  }

  settled() {
    return this.#calm.settled()
  }

  async compile(object: THREE.Object3D, rank?: number) {
    const { scenePass } = this
    const renderer = this.#renderer as any
    scenePass._setupRenderTarget(renderer)
    const context = scenePass._getContextNode(renderer)
    const main: Stage = { camera: this.#camera, target: scenePass.renderTarget, mrt: scenePass._mrt, context, depth: SCENE_DEPTH }
    if (!this.#shadows.stages().length) await this.#warmer.warm(object, [main], rank)
    const shades = this.#shadows.stages().map((stage) => ({ ...stage, context, depth: SHADE_DEPTH }))
    for (const { dress } of shades) (dress as any).colorNode = (shades[0].dress as any).colorNode
    this.#shadows.sweep(object)
    await this.#warmer.warm(object, [main, ...shades], rank)
  }

  compileFor(object: THREE.Object3D, stage: Pick<Stage, 'camera' | 'target' | 'scene'>, rank?: number) {
    ;(stage.scene as any).fogNode = this.#haze.node
    return this.#warmer.warm(object, [{ ...stage, context: (this.#renderer as any).contextNode, depth: 0 }], rank)
  }

  set scale(value: number) {
    this.scenePass.setResolutionScale(value)
  }

  set hazeFloor(value: number) {
    this.#haze.floor.value = value
  }

  dispose() {
    this.#pipeline.dispose()
  }
}
