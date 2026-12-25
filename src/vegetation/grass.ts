import * as THREE from 'three/webgpu'
import type { Ctx } from '../core/context'
import type { Frame, Tier } from '../types'
import { View, type Cell } from './cells'
import { HEAD_STEP, grassMaterial, type GrassNodes } from './grass-material'
import { uEye, uZoom } from './nodes'
import { Trample } from './trample'

export interface GrassOptions {
  density?: THREE.Texture | ((x: number, z: number) => number)
  color?: THREE.Texture
  heightTexture: THREE.Texture
  worldSize: number
  nodes?: GrassNodes
  occupied?: (x: number, z: number) => boolean
}

interface Ring {
  patch: number
  side: number
  blades: number
  joints: number
  from: number
  to: number
  height: number
  width: number
  spread: number
  facing: number
}

interface Belt {
  ring: Ring
  spacing: number
  data: Float32Array
  buffer: THREE.InstancedBufferAttribute
  range: { start: number; count: number }
  parts: THREE.Mesh<THREE.InstancedBufferGeometry>[]
  count: number
  capacity: number
}

const RINGS: Record<Tier, Ring[]> = {
  low: [
    { patch: 4, side: 9, blades: 4, joints: 2, from: 0, to: 11, height: 0.34, width: 0.026, spread: 0.62, facing: 0.5 },
    { patch: 8, side: 9, blades: 3, joints: 1, from: 11, to: 34, height: 0.36, width: 0.06, spread: 0.55, facing: 0.85 }
  ],
  medium: [
    { patch: 4, side: 14, blades: 5, joints: 2, from: 0, to: 14, height: 0.34, width: 0.021, spread: 0.6, facing: 0.42 },
    { patch: 8, side: 13, blades: 4, joints: 1, from: 14, to: 38, height: 0.36, width: 0.044, spread: 0.55, facing: 0.8 },
    { patch: 16, side: 13, blades: 3, joints: 1, from: 38, to: 78, height: 0.38, width: 0.1, spread: 0.5, facing: 1 }
  ],
  high: [
    { patch: 4, side: 19, blades: 6, joints: 3, from: 0, to: 17, height: 0.34, width: 0.017, spread: 0.62, facing: 0.36 },
    { patch: 8, side: 18, blades: 5, joints: 2, from: 17, to: 46, height: 0.36, width: 0.034, spread: 0.55, facing: 0.75 },
    { patch: 16, side: 17, blades: 4, joints: 1, from: 46, to: 108, height: 0.38, width: 0.085, spread: 0.5, facing: 1 }
  ],
  ultra: [
    { patch: 4, side: 23, blades: 7, joints: 4, from: 0, to: 20, height: 0.34, width: 0.0155, spread: 0.62, facing: 0.34 },
    { patch: 8, side: 22, blades: 5, joints: 2, from: 20, to: 58, height: 0.36, width: 0.03, spread: 0.55, facing: 0.75 },
    { patch: 16, side: 20, blades: 4, joints: 1, from: 58, to: 140, height: 0.38, width: 0.08, spread: 0.5, facing: 1 }
  ]
}

const FADE = 0.26

function turf(ring: Ring) {
  const { side, blades, joints } = ring
  const points = joints * 2 + 1
  const total = side * side * blades
  const seat = new Float32Array(total * points * 4)
  const across = new Float32Array(total * points * 2)
  const index = new Uint32Array(total * (joints * 2 - 1) * 3)
  let v = 0
  let f = 0
  for (let z = 0; z < side; z++) {
    for (let x = 0; x < side; x++) {
      for (let blade = 0; blade < blades; blade++) {
        const base = v
        for (let j = 0; j <= joints; j++) {
          const t = (j / joints) ** 0.86
          const bud = joints > 1 ? (j / joints) * 0.9 : j ? 1 : 0.915
          for (const s of j === joints ? [0] : [-0.5, 0.5]) {
            seat.set([x, z, z * side + x + blade * 1031, t], v * 4)
            across[v * 2] = s
            across[v * 2 + 1] = bud
            v++
          }
        }
        for (let j = 0; j < joints; j++) {
          const a = base + j * 2
          index.set([a, a + 1, a + 2], f)
          f += 3
          if (j === joints - 1) continue
          index.set([a + 1, a + 3, a + 2], f)
          f += 3
        }
      }
    }
  }
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v * 3), 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(v * 3).fill(0.577), 3))
  geometry.setAttribute('grassSeat', new THREE.BufferAttribute(seat, 4))
  geometry.setAttribute('grassSide', new THREE.BufferAttribute(across, 2))
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity)
  return geometry
}

function blossoms({ side }: Ring, buffer: THREE.InstancedBufferAttribute) {
  const total = Math.ceil(side ** 2 / HEAD_STEP)
  const seat = new Float32Array(total * 16)
  const corner = new Float32Array(total * 8)
  const index = new Uint16Array(total * 6)
  for (let i = 0; i < total; i++) {
    const at = i * HEAD_STEP
    for (let k = 0; k < 4; k++) {
      seat.set([at % side, Math.floor(at / side), at, 1], (i * 4 + k) * 4)
      corner.set([k % 2 ? 1 : -1, k > 1 ? 1 : -1], (i * 4 + k) * 2)
    }
    index.set([0, 1, 2, 2, 1, 3].map((v) => v + i * 4), i * 6)
  }
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 12), 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(total * 12).fill(0.577), 3))
  geometry.setAttribute('grassSeat', new THREE.BufferAttribute(seat, 4))
  geometry.setAttribute('grassSide', new THREE.BufferAttribute(corner, 2))
  geometry.setAttribute('grassPatch', buffer)
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity)
  return geometry
}

function grows(occupied: (x: number, z: number) => boolean, x: number, z: number, patch: number) {
  for (let i = 0; i < 9; i++) if (occupied(x + ((i % 3) * 0.4 + 0.1) * patch, z + (Math.floor(i / 3) * 0.4 + 0.1) * patch)) return true
  return false
}

function bakeMask(density: (x: number, z: number) => number, worldSize: number) {
  const side = 512
  const data = new Uint8Array(side * side * 4)
  for (let z = 0; z < side; z++) {
    for (let x = 0; x < side; x++) {
      data[(z * side + x) * 4] = Math.round(255 * THREE.MathUtils.clamp(density(((x + 0.5) / side - 0.5) * worldSize, ((z + 0.5) / side - 0.5) * worldSize), 0, 1))
      data[(z * side + x) * 4 + 1] = 70
      data[(z * side + x) * 4 + 3] = 255
    }
  }
  const map = new THREE.DataTexture(data, side, side)
  map.minFilter = map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

export class Grass {
  readonly group = new THREE.Group()
  readonly trample: Trample
  #ctx: Ctx
  #options: GrassOptions
  #materials: THREE.Material[]
  #belts: Belt[]
  #view = new View()
  #own: THREE.Texture | null = null
  #box: Cell = { min: new THREE.Vector3(), max: new THREE.Vector3(), chunks: [], distance: 0 }
  #size = new THREE.Vector2()

  static async create(ctx: Ctx, options: GrassOptions): Promise<Grass> {
    return new Grass(ctx, options)
  }

  private constructor(ctx: Ctx, options: GrassOptions) {
    this.#ctx = ctx
    this.#options = options
    const { tier } = ctx.quality
    this.trample = new Trample(tier === 'low' ? 128 : 256)
    const mask = typeof options.density === 'function' ? (this.#own = bakeMask(options.density, options.worldSize)) : (options.density ?? options.heightTexture)
    const field = { heightTexture: options.heightTexture, worldSize: options.worldSize, mask, color: options.color ?? null, nodes: options.nodes ?? {} }
    this.#materials = (['blade', 'head'] as const).map((part) => grassMaterial(field, this.trample, part))
    this.group.name = 'grass'
    this.#belts = RINGS[tier].map((ring) => {
      const geometry = turf(ring)
      const spacing = ring.patch / ring.side
      const outer = ring.to * (1 + FADE)
      const capacity = Math.ceil((outer * 2) / ring.patch + 2) ** 2
      const data = new Float32Array(capacity * 2)
      const buffer = new THREE.InstancedBufferAttribute(data, 2)
      buffer.setUsage(THREE.DynamicDrawUsage)
      geometry.setAttribute('grassPatch', buffer)
      const start = ring.from * (1 - FADE)
      const limits = new THREE.Vector4(ring.from ? start : -2, ring.from ? ring.from : -1, outer, spacing)
      const shape = new THREE.Vector4(ring.height, ring.width, ring.spread, ring.facing)
      const parts = [geometry, ...(ring.joints > 1 && ring.facing < 0.8 ? [blossoms(ring, buffer)] : [])].map((part, i) => {
        part.instanceCount = 0
        const mesh = new THREE.Mesh(part, this.#materials[i])
        mesh.name = `${i ? 'flowers' : 'grass'} ${ring.from}-${ring.to}`
        mesh.frustumCulled = false
        mesh.matrixAutoUpdate = false
        mesh.matrixWorldAutoUpdate = false
        mesh.receiveShadow = true
        mesh.castShadow = false
        mesh.userData.limits = limits
        mesh.userData.shape = shape
        this.group.add(mesh)
        return mesh
      })
      return { ring, spacing, data, buffer, range: { start: 0, count: 0 }, parts, count: 0, capacity }
    })
    ctx.scene.add(this.group)
    this.update({ dt: 0, time: 0 })
  }

  update(frame: Frame) {
    const { camera, car, renderer } = this.#ctx
    camera.updateMatrixWorld()
    this.trample.update(car, frame.dt)
    uEye.value.setFromMatrixPosition(camera.matrixWorld)
    renderer.getDrawingBufferSize(this.#size)
    uZoom.value = (Math.tan((camera.fov * Math.PI) / 360) / 0.4663) * THREE.MathUtils.clamp(980 / this.#size.y, 0.72, 1.5)
    if (!this.#view.moved(camera, 0.6)) return
    const { eye } = this.#view
    const { ground } = this.#ctx
    const { occupied, worldSize } = this.#options
    const half = worldSize / 2
    const box = this.#box
    for (const belt of this.#belts) {
      const { patch } = belt.ring
      const outer = belt.ring.to * (1 + FADE) + 1
      const inner = belt.ring.from * (1 - FADE) - 1
      belt.count = 0
      const x0 = Math.floor((eye.x - outer) / patch)
      const x1 = Math.floor((eye.x + outer) / patch)
      const z0 = Math.floor((eye.z - outer) / patch)
      const z1 = Math.floor((eye.z + outer) / patch)
      for (let iz = z0; iz <= z1; iz++) {
        for (let ix = x0; ix <= x1; ix++) {
          const x = ix * patch
          const z = iz * patch
          if (x < -half || z < -half || x + patch > half || z + patch > half) continue
          const dx = Math.max(x - eye.x, 0, eye.x - x - patch)
          const dz = Math.max(z - eye.z, 0, eye.z - z - patch)
          if (dx * dx + dz * dz > outer * outer) continue
          const fx = Math.max(Math.abs(x - eye.x), Math.abs(x + patch - eye.x))
          const fz = Math.max(Math.abs(z - eye.z), Math.abs(z + patch - eye.z))
          const low = ground.height(x, z)
          const high = ground.height(x + patch, z + patch)
          const third = ground.height(x + patch, z)
          const fourth = ground.height(x, z + patch)
          const top = Math.max(low, high, third, fourth)
          const bottom = Math.min(low, high, third, fourth)
          const dy = Math.max(bottom - eye.y, 0, eye.y - top)
          if (dx * dx + dz * dz + dy * dy > outer * outer) continue
          if (inner > 0 && fx * fx + fz * fz + dy * dy < inner * inner) continue
          box.min.set(x - 0.6, bottom - patch * 0.25, z - 0.6)
          box.max.set(x + patch + 0.6, top + patch * 0.25 + 0.8, z + patch + 0.6)
          if (!this.#view.box(box, 1.2 + Math.sqrt(dx * dx + dz * dz) * 0.022)) continue
          if (occupied && !grows(occupied, x, z, patch)) continue
          if (belt.count >= belt.capacity) break
          belt.data[belt.count * 2] = x
          belt.data[belt.count * 2 + 1] = z
          belt.count++
        }
      }
      for (const mesh of belt.parts) {
        mesh.geometry.instanceCount = belt.count
        mesh.visible = belt.count > 0
      }
      if (!belt.count) continue
      const ranges = belt.buffer.updateRanges as { start: number; count: number }[]
      belt.range.count = belt.count * 2
      ranges.length = 0
      ranges.push(belt.range)
      belt.buffer.needsUpdate = true
    }
  }

  counts() {
    return this.#belts.map(({ ring, count }) => ({ patches: count, tufts: count * ring.side ** 2, blades: count * ring.side ** 2 * ring.blades }))
  }

  dispose() {
    this.group.removeFromParent()
    for (const { parts } of this.#belts) for (const mesh of parts) mesh.geometry.dispose()
    for (const material of this.#materials) material.dispose()
    this.trample.dispose()
    this.#own?.dispose()
  }
}
