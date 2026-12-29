import { DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from 'three/webgpu'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { again } from './net'
import { readPlanes } from './pixels'
import { assetUrl } from './url'

export { assetUrl }

export const PATCHES = ['tex/patches.webp', 1, 3] as const
const HANDS = 2

export interface TextureOptions {
  srgb?: boolean
  repeat?: boolean
  anisotropy?: number
}

export class Assets {
  loaded = 0
  total = 0
  onProgress: (ratio: number) => void = () => {}
  #cache = new Map<string, Promise<any>>()
  #gltf = new GLTFLoader()
  #image = new TextureLoader()

  constructor() {
    if (typeof Worker === 'function') MeshoptDecoder.useWorkers(HANDS)
    this.#gltf.setMeshoptDecoder(MeshoptDecoder)
  }

  #once<T>(key: string, load: () => Promise<T>): Promise<T> {
    const known = this.#cache.get(key)
    if (known) return known
    this.total++
    const job = load().then(
      (value) => {
        this.loaded++
        this.onProgress(this.loaded / this.total)
        return value
      },
      (error) => {
        this.loaded++
        this.#cache.delete(key)
        throw error
      }
    )
    this.#cache.set(key, job)
    return job
  }

  async #picture(path: string) {
    const answer = await fetch(assetUrl(path))
    if (!answer.ok) throw new Error(`${answer.status} ${path}`)
    const link = URL.createObjectURL(await answer.blob())
    return this.#image.loadAsync(link).finally(() => URL.revokeObjectURL(link))
  }

  forget(path: string) {
    this.#cache.delete(path)
  }

  gltf(path: string): Promise<GLTF> {
    return this.#once(path, async () => {
      const gltf = await this.#gltf.loadAsync(assetUrl(path))
      ;(gltf as { parser: unknown }).parser = null
      return gltf
    })
  }

  json<T = any>(path: string): Promise<T> {
    return this.#once(path, () => fetch(assetUrl(path)).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status} ${path}`)))))
  }

  binary(path: string): Promise<ArrayBuffer> {
    return this.#once(path, () => fetch(assetUrl(path)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status} ${path}`)))))
  }

  texture(path: string, options: TextureOptions = {}): Promise<Texture> {
    const { srgb = false, repeat = true, anisotropy = 8 } = options
    return this.#once(`${path}|${srgb}|${repeat}`, async () => {
      const texture: Texture = await again(() => this.#picture(path))
      texture.colorSpace = srgb ? SRGBColorSpace : NoColorSpace
      if (repeat) texture.wrapS = texture.wrapT = RepeatWrapping
      texture.anisotropy = anisotropy
      texture.needsUpdate = true
      return texture
    })
  }

  planes(path: string, columns: number, rows: number, anisotropy = 8): Promise<Texture> {
    return this.#once(path, async () => {
      const { data, width, height } = await readPlanes(path, columns, rows)
      const texture = new DataTexture(data, width, height)
      texture.wrapS = texture.wrapT = RepeatWrapping
      texture.magFilter = LinearFilter
      texture.minFilter = LinearMipmapLinearFilter
      texture.generateMipmaps = true
      texture.anisotropy = anisotropy
      texture.needsUpdate = true
      return texture
    })
  }
}

export const solid = (r: number, g: number, b: number, a = 255, srgb = false) => {
  const texture = new DataTexture(new Uint8Array([r, g, b, a]), 1, 1)
  if (srgb) texture.colorSpace = SRGBColorSpace
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.minFilter = texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}
