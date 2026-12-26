import * as THREE from 'three/webgpu'
import { cubeTexture, pmremTexture, positionWorldDirection, vec4 } from 'three/tsl'
import { shared } from '../core/uniforms'

const SIZE = 256
const LEVELS = 6
const STEP = 0.004

export interface Share {
  light: THREE.Texture
  weight: number
}

const hollow = () => {
  const cube = new THREE.CubeTexture()
  ;(cube as any).isRenderTargetTexture = true
  return cube
}

export class Ambient {
  readonly node: any
  readonly gain = shared(1)
  #renderer: THREE.WebGPURenderer
  #target: THREE.CubeRenderTarget
  #camera: THREE.CubeCamera
  #box: THREE.Mesh
  #cubes = [cubeTexture(hollow() as any), cubeTexture(hollow() as any)] as any[]
  #weights = [shared(1), shared(0)]
  #level = shared(0)
  #shown: [THREE.Texture | null, THREE.Texture | null, number, number] = [null, null, -1, -1]
  #turn = LEVELS

  constructor(renderer: THREE.WebGPURenderer) {
    this.#renderer = renderer
    this.node = pmremTexture(hollow() as any)
    this.#target = new THREE.CubeRenderTarget(SIZE, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: false, type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false } as any)
    const { texture } = this.#target as any
    texture.name = 'ambient'
    texture.isPMREMTexture = true
    for (let level = 0; level < LEVELS; level++) texture.mipmaps.push({ width: SIZE >> level, height: SIZE >> level })
    this.#camera = new THREE.CubeCamera(1, 10, this.#target as any)
    const material = new THREE.NodeMaterial()
    material.name = 'ambient'
    material.side = THREE.BackSide
    material.blending = THREE.NoBlending
    material.depthTest = false
    material.depthWrite = false
    const read = (i: number) => this.#cubes[i].sample(positionWorldDirection).level(this.#level).rgb.mul(this.#weights[i])
    material.fragmentNode = vec4(read(0).add(read(1)), 1)
    this.#box = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), material)
  }

  get output() {
    return this.node.mul(this.gain)
  }

  #paint(level: number) {
    this.#level.value = level
    this.#camera.activeMipmapLevel = level
    this.#camera.update(this.#renderer as any, this.#box as any)
  }

  update(shares: Share[]) {
    if (!shares.length) return
    if (shares.length === 1) {
      this.node.value = shares[0].light
      this.gain.value = shares[0].weight
      this.#shown[0] = null
      return
    }
    const [a, b] = shares
    const [lightA, lightB, weightA, weightB] = this.#shown
    const fresh = lightA !== a.light || lightB !== b.light
    if (fresh || Math.abs(weightA - a.weight) + Math.abs(weightB - b.weight) > STEP) {
      this.#cubes[0].value = a.light
      this.#cubes[1].value = b.light
      this.#weights[0].value = a.weight
      this.#weights[1].value = b.weight
      this.#shown = [a.light, b.light, a.weight, b.weight]
      this.#turn = 0
    }
    if (fresh) while (this.#turn < LEVELS) this.#paint(LEVELS - 1 - this.#turn++)
    for (let i = 0; i < 2 && this.#turn < LEVELS; i++) this.#paint(LEVELS - 1 - this.#turn++)
    this.node.value = this.#target.texture
    this.gain.value = 1
  }
}
