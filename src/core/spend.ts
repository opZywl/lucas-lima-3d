import type * as THREE from 'three/webgpu'

type Sheet = THREE.DataTexture | THREE.DataArrayTexture
type Shelf = { has(key: object): boolean; get(key: object): { buffer?: unknown; bufferGPU?: unknown } }

export function spend(sheet: Sheet) {
  sheet.onUpdate = () => {
    ;(sheet.image as { data: unknown }).data = null
    sheet.onUpdate = null
  }
}

export function empty(geometry: THREE.BufferGeometry, renderer: THREE.WebGPURenderer) {
  const shelf = (renderer as unknown as { backend: Shelf }).backend
  for (const attribute of [...Object.values(geometry.attributes), geometry.index]) {
    const own = attribute as THREE.BufferAttribute | null
    if (!own?.array.length || !shelf.has(own)) continue
    const { buffer, bufferGPU } = shelf.get(own)
    if (buffer ?? bufferGPU) own.array = new (own.array.constructor as new (length: number) => THREE.TypedArray)(0)
  }
}
