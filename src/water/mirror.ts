import * as THREE from 'three/webgpu'
import { Fn, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, dot, float, length, mix, normalize, positionWorld, screenUV, sin, smoothstep, texture, vec2, vec3, vec4 } from 'three/tsl'
import type { Assets } from '../core/assets'
import type { Stage } from '../core/warm'
import { shared, uTime } from '../core/uniforms'
import type { Tier } from '../types'

const FOLD = 0.02
const SHY = 0.05
const SWAY = 0.0055
const BEGIN = 90
const AFAR = 320
const PIXELS: Record<Tier, number> = { low: 0, medium: 768 * 432, high: 1152 * 648, ultra: 1600 * 900 }

export type Warm = (object: THREE.Object3D, stage: Pick<Stage, 'camera' | 'target' | 'scene'>) => Promise<unknown>

export interface Pool {
  name: string
  level: number
  x: number
  z: number
  reach: number
  depth: (spot: any) => any
  slope: (spot: any) => any
  glow: (spot: any) => any
}

const sink = (world: any, level: number) => {
  const eye = cameraPosition as any
  const low = vec3(world.x, float(level * 2).sub(world.y), world.z) as any
  const out = low.sub(eye).toVar()
  const share = eye.y.sub(level).max(SHY).div(eye.y.sub(low.y).max(SHY)).toVar()
  const spot = eye.xz.add(out.xz.mul(share)).toVar()
  return { low, out, share, spot }
}

const onWater = (world: any, level: number): any =>
  (Fn as any)(() => {
    const eye = cameraPosition as any
    const { low, out, share, spot } = sink(world, level)
    const line = out.xz.div(length(out.xz).max(0.01)).toVar()
    const far = length(out).mul(share.oneMinus())
    const run = dot(spot, line).toVar()
    const swing = sin(run.mul(0.83).add(uTime.mul(1.25))).add(sin(run.mul(0.31).sub(uTime.mul(0.7))).mul(0.8)).mul(far).mul(SWAY)
    const place = low.add(vec3(line.y.negate(), 0, line.x).mul(swing)).toVar()
    const clip = cameraProjectionMatrix.mul(cameraViewMatrix as any).mul(vec4(place, 1)).toVar() as any
    const fold = eye.y.sub(low.y).div(eye.y.sub(level).max(SHY)).sub(1)
    const flat = clip.z.add((cameraProjectionMatrix as any).element(3).z.mul(fold))
    return vec4(clip.xy, flat.add(clip.z.sub(clip.w).mul(FOLD)), clip.w)
  })()

const reflected = (pool: Pool, colour: any, world: any = positionWorld): { colour: any; veil: any } => {
  const eye = cameraPosition as any
  const { spot } = sink(world, pool.level)
  const back = normalize(eye.sub(vec3(spot.x, pool.level, spot.y))).toVar() as any
  const low = back.y.clamp(0, 1).oneMinus()
  const lines = smoothstep(0.014, 0.034, dot(pool.slope(spot), normalize(vec2(back.x, back.z))).abs())
  const inside = smoothstep(pool.reach, pool.reach * 0.93, length(spot.sub(vec2(pool.x, pool.z))))
  const dry = smoothstep(0, 0.4, world.y.sub(pool.level))
  const veil = mix(float(0.66), float(0.94), low).mul(lines.mul(0.34).oneMinus()).mul(smoothstep(0.03, 0.5, pool.depth(spot))).mul(inside).mul(dry)
  return { colour: colour.mul(vec3(0.86, 0.9, 1)).add(pool.glow(spot)), veil }
}

const sphere = new THREE.Sphere()
const frustum = new THREE.Frustum()
const both = new THREE.Matrix4()
const ground = new THREE.Color()

export class Mirror {
  readonly pool: Pool
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera()
  readonly target: THREE.RenderTarget | null = null
  readonly shine = shared(0)
  readonly #pixels: number
  #asked = false
  #wide = 0

  constructor(pool: Pool, tier: Tier) {
    this.pool = pool
    this.scene.name = `mirror ${pool.name}`
    this.scene.matrixWorldAutoUpdate = false
    this.camera.matrixAutoUpdate = this.camera.matrixWorldAutoUpdate = false
    this.#pixels = PIXELS[tier]
    if (!this.#pixels) return
    this.target = new THREE.RenderTarget(16, 9, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: false })
    this.target.texture.name = this.scene.name
  }

  look(xz: any, slope: any, view: any, away: any): any {
    const { target } = this
    if (!target) return null
    const line = normalize(view.xz).toVar()
    const calm = smoothstep(420, 30, away).toVar()
    const [aside, along] = [slope.x.mul(line.y).sub(slope.y.mul(line.x)), dot(slope, line)]
    const run = dot(xz, line).toVar()
    const swing = sin(run.mul(0.83).add(uTime.mul(1.25))).add(sin(run.mul(0.31).sub(uTime.mul(0.7))).mul(0.8))
    const spot = vec2(screenUV.x.oneMinus(), screenUV.y).add(vec2(aside.mul(0.015).add(swing.mul(0.0005)), along.mul(0.06)).mul(calm)).toVar()
    const seen = (texture as any)(target.texture, spot).level(0).toVar()
    const veil = mix(float(0.6), float(0.92), view.y.clamp(0, 1).oneMinus()).mul(smoothstep(0.03, 0.5, this.pool.depth(xz))).mul(this.shine)
    return vec4(seen.rgb.div(seen.a.max(0.02)).mul(vec3(0.88, 0.92, 1)), seen.a.mul(veil))
  }

  add(object: THREE.Object3D, warm: Warm) {
    object.updateMatrixWorld(true)
    return warm(object, { camera: this.camera, target: this.target!, scene: this.scene }).then(() => void this.scene.add(object))
  }

  async #stock(assets: Assets, warm: Warm) {
    const { scene } = await assets.gltf(`water/${this.pool.name}.glb`)
    const dye = attribute('color', 'vec4') as any
    const material = new THREE.MeshBasicNodeMaterial({ side: THREE.FrontSide })
    material.name = this.scene.name
    material.colorNode = dye.rgb.mul(dye.rgb).mul(dye.a.oneMinus().mul(3).add(1))
    scene.traverse((node) => {
      const mesh = node as THREE.Mesh
      mesh.frustumCulled = false
      if (mesh.isMesh) mesh.material = material
    })
    await this.add(scene, warm)
  }

  update(eye: THREE.Vector3, assets: Assets, warm: Warm) {
    const { x, z, reach } = this.pool
    if (!this.target || this.#asked || Math.hypot(eye.x - x, eye.z - z) - reach > BEGIN) return
    this.#asked = true
    this.#stock(assets, warm).catch((error) => console.warn(this.scene.name, error))
  }

  render(renderer: THREE.WebGPURenderer, from: THREE.PerspectiveCamera) {
    const { target, camera, scene, pool } = this
    const eye = from.matrixWorld.elements
    const high = eye[13] - pool.level
    const away = Math.hypot(eye[12] - pool.x, eye[14] - pool.z) - pool.reach
    sphere.center.set(pool.x, pool.level, pool.z)
    sphere.radius = pool.reach
    const seen = !!target && scene.children.length > 0 && high > 0.1 && away < AFAR && frustum.setFromProjectionMatrix(both.multiplyMatrices(from.projectionMatrix, from.matrixWorldInverse), from.coordinateSystem).intersectsSphere(sphere)
    this.shine.value = seen ? THREE.MathUtils.smoothstep(AFAR - away, 0, 60) : 0
    if (!seen || !target) return
    const wide = Math.round(Math.sqrt(this.#pixels * from.aspect) / 32) * 32
    if (wide !== this.#wide) {
      this.#wide = wide
      target.setSize(wide, Math.max(32, Math.round(this.#pixels / wide)))
    }
    const { elements } = camera.matrixWorld.copy(from.matrixWorld)
    for (const at of [1, 5, 9]) elements[at] *= -1
    for (const at of [0, 1, 2]) elements[at] *= -1
    elements[13] = pool.level * 2 - elements[13]
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert()
    camera.coordinateSystem = from.coordinateSystem
    camera.projectionMatrix.copy(from.projectionMatrix)
    camera.projectionMatrix.elements[8] *= -1
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    camera.near = from.near
    camera.far = from.far
    const before = renderer.getRenderTarget()
    const alpha = renderer.getClearAlpha()
    renderer.getClearColor(ground as any)
    renderer.setClearColor(0x000000, 0)
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(before)
    renderer.setClearColor(ground, alpha)
  }

  dispose() {
    this.target?.dispose()
  }
}
