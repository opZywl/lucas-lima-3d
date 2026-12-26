import * as THREE from 'three/webgpu'
import { uFocus, uSunDirection } from '../src/core/uniforms.ts'
import { Grass } from '../src/vegetation/grass.ts'
import type { Placements } from '../src/vegetation/placements.ts'
import { SPECIES, SPECIES_NAMES, isSpecies, type Species } from '../src/vegetation/species.ts'
import { Vegetation } from '../src/vegetation/vegetation.ts'
import { createStage } from './stage.ts'

class Garden {
  rows: Record<string, number[]> = {}
  people: [number, number][] = []
  #state = 7

  random() {
    this.#state = (Math.imul(this.#state, 1664525) + 1013904223) >>> 0
    return this.#state / 4294967296
  }

  add(name: Species, x: number, z: number, scale = 1, yaw = this.random() * Math.PI * 2, tint = 0.86 + this.random() * 0.28) {
    ;(this.rows[name] ??= []).push(x, hills(x, z), z, yaw, scale, tint)
  }

  get placements() {
    return Object.fromEntries(Object.entries(this.rows).map(([name, row]) => [name, new Float32Array(row)])) as Placements
  }

  get size() {
    return Object.values(this.rows).reduce((sum, row) => sum + row.length / 6, 0)
  }
}

let relief = 0
const hills = (x: number, z: number) => relief * (Math.sin(x * 0.043) * Math.cos(z * 0.037) * 1.6 + Math.sin(x * 0.013 + 1) * Math.sin(z * 0.017) * 5)

interface Scene {
  eye: number[]
  at: number[]
  night?: boolean
  snow?: number
  floor?: number
  grass?: boolean
}

const TREES = SPECIES_NAMES.filter((name) => SPECIES[name].kind === 'tree')
const FOREST: [Species, number][] = [['fir_a', 4], ['fir_b', 4], ['fir_c', 3], ['fir_small', 3], ['araucaria_a', 2], ['araucaria_b', 2], ['leafy_a', 3], ['leafy_b', 3]]
const SMALL = SPECIES_NAMES.filter((name) => SPECIES[name].kind !== 'tree')

function row(garden: Garden, names: Species[], z: number, gap: number, people: boolean) {
  let x = 0
  for (const name of names) {
    const wide = Math.max(SPECIES[name].crownRadius, 0.35)
    x += wide
    garden.add(name, x, z, 1, 0.4, 1)
    if (people) garden.people.push([x + wide * 0.45, z + 2.4])
    x += wide + gap
  }
  return x
}

function wood(garden: Garden, mix: [Species, number][], count: number, reach: number, clear: number) {
  const total = mix.reduce((sum, [, weight]) => sum + weight, 0)
  const taken = new Map<string, [number, number][]>()
  let tries = 0
  while (garden.size < count && tries++ < count * 12) {
    const x = (garden.random() - 0.5) * reach
    const z = (garden.random() - 0.5) * reach
    if (Math.hypot(x, z) < clear || Math.abs(x + Math.sin(z * 0.03) * 9) < 6) continue
    let roll = garden.random() * total
    const name = mix.find(([, weight]) => (roll -= weight) <= 0)?.[0] ?? mix[0][0]
    const key = `${Math.floor(x / 5)}_${Math.floor(z / 5)}`
    const near = taken.get(key) ?? []
    if (near.length) continue
    taken.set(key, [...near, [x, z]])
    garden.add(name, x, z, 0.78 + garden.random() * 0.46)
  }
}

const scenes: Record<string, (garden: Garden, query: URLSearchParams) => Scene> = {
  one(garden, query) {
    const asked = (query.get('only') ?? 'fir_a').split(',').filter(isSpecies)
    const width = row(garden, asked, 0, 0.5, false)
    const tall = Math.max(...asked.map((name) => SPECIES[name].height))
    garden.people.push([-Math.min(1.2, tall * 0.3), Math.min(1, tall * 0.2)])
    return { eye: [width / 2, tall * 0.42, Math.max(tall * 1.45, width * 0.82)], at: [width / 2, tall * 0.48, 0] }
  },
  lineup(garden) {
    const width = row(garden, TREES, 0, 1, true)
    return { eye: [width / 2, 7, width * 0.4], at: [width / 2, 7.4, 0] }
  },
  plants(garden) {
    const width = row(garden, SMALL, 0, 0.35, false)
    garden.people.push([-0.5, 0])
    return { eye: [width / 2, 1.9, width * 0.42], at: [width / 2, 0.9, 0] }
  },
  forest(garden) {
    relief = 1
    wood(garden, FOREST, 3500, 900, 9)
    for (let i = 0; i < 900; i++) garden.add((['bush_a', 'bush_b', 'bush_flower', 'fern', 'fern', 'fern'] as Species[])[Math.floor(garden.random() * 6)], (garden.random() - 0.5) * 220, (garden.random() - 0.5) * 220, 0.8 + garden.random() * 0.5)
    return { eye: [2, 2.4, 34], at: [-2, 4.4, 0], floor: 0, grass: true }
  },
  beach(garden) {
    let x = 0
    for (const name of ['palm_a', 'palm_c', 'palm_b', 'palm_a', 'palm_c', 'palm_b', 'palm_a'] as Species[]) garden.add(name, (x += 6 + garden.random() * 2.5), garden.random() * 7 - 3.5, 0.9 + garden.random() * 0.2)
    for (let i = 0; i < 46; i++) garden.add((['agave', 'beach_grass', 'beach_grass', 'bush_a', 'banana_plant'] as Species[])[Math.floor(garden.random() * 4.35)], garden.random() * 58, garden.random() * 16 - 10, 0.75 + garden.random() * 0.45)
    garden.people.push([26, 4])
    return { eye: [30, 2, 22], at: [29, 4.6, 0] }
  },
  night(garden) {
    for (const [px, pz, scale] of [[0, 0, 1], [8.5, -4, 0.92], [-8, -5, 1.05], [2, -11, 0.98]] as const) garden.add('ipe_white', px, pz, scale)
    garden.add('birch_bare', -13, -1)
    garden.add('birch_bare', 14, -2)
    garden.people.push([2.6, 3.4])
    return { eye: [1.5, 2, 16], at: [0.6, 3.6, 0], night: true }
  },
  snow(garden) {
    relief = 0.6
    wood(garden, [['fir_a', 4], ['fir_b', 4], ['fir_c', 4], ['fir_small', 4], ['birch_bare', 1]], 1300, 420, 8)
    return { eye: [1, 2.2, 26], at: [-1, 5, 0], snow: 0.95, floor: 0, grass: true }
  },
  distance(garden) {
    relief = 3.4
    wood(garden, FOREST, 3500, 900, 9)
    return { eye: [30, 30, 250], at: [-10, 2, -60], floor: 0, grass: true }
  },
  grass(garden) {
    relief = 0.45
    for (let i = 0; i < 60; i++) garden.add((['bush_a', 'bush_b', 'bush_flower', 'fern', 'reed'] as Species[])[Math.floor(garden.random() * 5)], garden.random() * 26 - 13, garden.random() * -30 + 3, 0.8 + garden.random() * 0.4)
    return { eye: [3.4, 1.9, 9], at: [0, 0.5, -2], floor: 0, grass: true }
  }
}

function land(side: number, tone: number) {
  const width = 257
  const heights = new Float32Array(width * width)
  const mask = new Uint8Array(width * width * 4)
  for (let z = 0; z < width; z++) {
    for (let x = 0; x < width; x++) {
      const wx = (x / (width - 1) - 0.5) * side
      const wz = (z / (width - 1) - 0.5) * side
      heights[z * width + x] = hills(wx, wz)
      const path = Math.abs(wx + Math.sin(wz * 0.03) * 9)
      mask.set([Math.round(255 * THREE.MathUtils.smoothstep(path, 2.2, 5)), Math.round(56 + 56 * Math.sin(wx * 0.05) * Math.sin(wz * 0.06)), tone, 255], (z * width + x) * 4)
    }
  }
  const heightTexture = new THREE.DataTexture(heights, width, width, THREE.RedFormat, THREE.FloatType)
  heightTexture.needsUpdate = true
  const density = new THREE.DataTexture(mask, width, width)
  density.minFilter = density.magFilter = THREE.LinearFilter
  density.needsUpdate = true
  const geometry = new THREE.PlaneGeometry(side, side, width - 1, width - 1).rotateX(-Math.PI / 2)
  const position = geometry.attributes.position
  for (let i = 0; i < position.count; i++) position.setY(i, hills(position.getX(i), position.getZ(i)))
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardNodeMaterial({ color: tone > 128 ? 0xdfe6ee : 0x4c5a2c, roughness: 1 }))
  mesh.receiveShadow = true
  return { heightTexture, density, mesh, worldSize: side }
}

export async function studio(view: string, query: URLSearchParams) {
  const stretch = Number(query.get('lod') ?? 1)
  for (const { lod } of Object.values(SPECIES)) {
    lod.near *= stretch
    lod.far *= stretch
  }
  const garden = new Garden()
  const scene = (scenes[view] ?? scenes.lineup)(garden, query)
  const stage = await createStage({ eye: scene.eye, at: scene.at, night: scene.night, floor: scene.floor ?? 400 })
  stage.ground.height = hills
  if (relief) {
    const [ex, ey, ez] = query.get('eye')?.split(',').map(Number) ?? scene.eye
    const [ax, ay, az] = query.get('at')?.split(',').map(Number) ?? scene.at
    stage.camera.position.set(ex, ey + hills(ex, ez), ez)
    stage.camera.lookAt(ax, ay + hills(ax, az), az)
  }
  const body = new THREE.MeshStandardNodeMaterial({ color: 0x9a9792, roughness: 0.8 })
  for (const [x, z] of garden.people) {
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 1.33, 4, 12), body)
    mesh.position.set(x, hills(x, z) + 0.875, z)
    mesh.castShadow = mesh.receiveShadow = true
    stage.scene.add(mesh)
  }
  const snow = Number(query.get('snow') ?? scene.snow ?? 0)
  const aim = query.get('sun')?.split(',').map(Number)
  if (aim) stage.sun.position.set(aim[0], aim[1], aim[2]).setLength(28)
  if (query.get('shadow') === '0') stage.sun.castShadow = false
  uSunDirection.value.copy(stage.sun.position).normalize()
  const vegetation = await Vegetation.create(stage, garden.placements, { snow: () => snow })
  stage.scene.add(vegetation.group)
  let grass: Grass | null = null
  if (scene.grass) {
    const field = land(900, snow > 0.5 ? 255 : 0)
    stage.scene.add(field.mesh)
    if (query.get('off') !== 'grass') stage.scene.add((grass = await Grass.create(stage, field)).group)
  }
  const driving = query.get('drive') === '1'
  const box = driving ? new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 4.1), new THREE.MeshStandardNodeMaterial({ color: 0x2b2b2e, roughness: 0.4 })) : null
  if (box) {
    box.castShadow = true
    stage.scene.add(box)
  }
  let clock = 0
  stage.onFrame((frame) => {
    clock += frame.dt
    if (box) {
      const { car } = stage
      const z = 6 - ((clock * 5) % 26)
      const x = Math.sin(z * 0.16) * 2.2
      car.velocity.set(0, 0, -5)
      car.speed = 5
      car.position.set(x, hills(x, z) + 0.4, z)
      box.position.copy(car.position).y += 0.25
      car.wheels.forEach((wheel, i) => {
        const wx = x + (i % 2 ? 0.75 : -0.75)
        const wz = z + (i < 2 ? -1.3 : 1.3)
        wheel.contactPoint.set(wx, hills(wx, wz), wz)
      })
    }
    uFocus.value.copy(stage.camera.position)
    vegetation.update(frame)
    grass?.update(frame)
  })
  Object.assign(window, { __vegetation: vegetation, __grass: grass, __stats: () => ({ ...stage.stats(), plants: garden.size, counts: vegetation.counts(), grass: grass?.counts() }) })
  await stage.start()
}
