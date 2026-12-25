import * as THREE from 'three/webgpu'
import { asin, atan, clamp, dFdx, dFdy, float, floor, int, mix, normalMap, normalWorld, normalize, positionWorld, pow, smoothstep, texture, uniformArray, uv, vec2, vec3 } from 'three/tsl'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import ground from '../shared/ground.json'
import layout from '../shared/layout.json'
import skies from '../shared/skies.json'
import { assetUrl } from '../src/core/assets.ts'
import { Materials, SPECS } from '../src/core/materials.ts'
import { uNight, uSunColor, uSunDirection, uWeights } from '../src/core/uniforms.ts'
import { Sky } from '../src/sky/sky.ts'
import { BIOMES, type BiomeId } from '../src/types.ts'
import { createStage } from './stage.ts'

const query = new URLSearchParams(location.search)
const number = (name: string, fallback: number) => Number(query.get(name) ?? fallback)
const vista = query.get('vista') ?? 'parede'
const biome = (query.get('sky') ?? 'praia') as BiomeId
const stage = await createStage({ floor: 0, night: biome === 'lucas', fov: number('fov', vista === 'ceu' ? 60 : 32) })
const { scene, camera, renderer, assets, quality, climate, sun } = stage

quality.reflections = false
BIOMES.forEach((id, slot) => {
  climate.weights[id] = id === biome ? 1 : 0
  uWeights.value.setComponent(slot, climate.weights[id])
})
uNight.value = { lucas: 1, natal: 0.7, praia: 0, serra: 0 }[biome]
scene.background = null
scene.environment = null
scene.environmentIntensity = 1

const sky = await Sky.create(renderer, quality, layout as any, biome)
sky.update(climate, camera.position)
;(scene as any).environmentNode = sky.environment
scene.add(query.has('cru') ? await rawDome() : sky.dome)

const labels = document.createElement('div')
labels.style.cssText = 'position:fixed;inset:0;pointer-events:none;font:11px ui-monospace,Consolas,monospace;color:#fff'
document.body.append(labels)
const tags: { element: HTMLElement; anchor: THREE.Vector3 }[] = []

const rig = new THREE.Group()
rig.position.y = vista === 'chao' ? 0 : 1
rig.rotation.y = Math.PI - THREE.MathUtils.degToRad(skies[biome].sun.azimuth + number('giro', vista === 'chao' ? 118 : 48))
rig.updateMatrixWorld()
scene.add(rig)

const tag = (text: string, x: number, y: number, z: number) => {
  const element = document.createElement('span')
  element.textContent = text
  element.style.cssText = 'position:absolute;background:#110f10cc;padding:1px 4px;white-space:nowrap'
  labels.append(element)
  tags.push({ element, anchor: rig.localToWorld(new THREE.Vector3(x, y, z)) })
}

const metric = (geometry: THREE.BufferGeometry, width: number, height: number) => {
  const at = geometry.attributes.uv
  for (let i = 0; i < at.count; i++) at.setXY(i, at.getX(i) * width, (1 - at.getY(i)) * height)
  return geometry
}

const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.castShadow = mesh.receiveShadow = true
  rig.add(mesh)
  return mesh
}

const place = (eye: THREE.Vector3, at: THREE.Vector3) => {
  const given = (name: string) => query.get(name)?.split(',').map(Number) as [number, number, number] | undefined
  if (given('eye')) eye.set(...given('eye')!)
  if (given('at')) at.set(...given('at')!)
  camera.position.copy(rig.localToWorld(eye))
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.target.copy(rig.localToWorld(at))
  controls.update()
}

async function wall() {
  const materials = await Materials.create(stage, { snow: () => float(0) } as any)
  const each = number('por', 200)
  const names = query.get('nomes')?.split(',') ?? Object.keys(SPECS).slice(number('pagina', 0) * each, (number('pagina', 0) + 1) * each)
  await materials.load(names)
  const columns = number('colunas', Math.ceil(Math.sqrt(names.length * 2.1)))
  const rows = Math.ceil(names.length / columns)
  const panel = metric(new THREE.PlaneGeometry(2, 2), 2, 2)
  const ball = metric(new THREE.SphereGeometry(0.42, 64, 48), Math.PI * 0.84, Math.PI * 0.42)
  names.forEach((name, i) => {
    const x = ((i % columns) - (columns - 1) / 2) * 2.24
    const y = ((rows - 1) / 2 - Math.floor(i / columns)) * 2.24
    const material = query.has('y') ? flipped(materials.get(name) as THREE.MeshStandardNodeMaterial, name) : materials.get(name)
    add(panel, material, x, y, 0)
    add(ball, material, x + 0.52, y - 0.5, 0.62)
    tag(`${name} ${SPECS[name].size ?? ''}`, x - 1, y + 1, 0)
  })
  const reach = Math.max((rows * 2.24) / 2, (columns * 2.24) / 2 / camera.aspect) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
  place(new THREE.Vector3(0, 0, reach * 1.06 + 0.4), new THREE.Vector3(0, 0, 0))
}

function flipped(material: THREE.MeshStandardNodeMaterial, name: string) {
  const id = SPECS[name].tex
  if (!id) return material
  assets.texture(`tex/${id}_n.ktx2`, { anisotropy: 8 }).then((map) => {
    material.normalNode = (normalMap as any)((texture as any)(map, uv().div(SPECS[name].size ?? 2)), vec2(1, -1))
    material.needsUpdate = true
  })
  return material
}

async function floorStrip() {
  const [color, detail, water, foam, noise] = await Promise.all([
    assets.texture('terrain/ground_c.ktx2', { srgb: true, anisotropy: 8 }),
    assets.texture('terrain/ground_n.ktx2', { anisotropy: 8 }),
    assets.texture('tex/water_n.ktx2', { anisotropy: 8 }),
    assets.texture('tex/foam.ktx2', { anisotropy: 8 }),
    assets.texture('tex/noise.webp')
  ])
  Object.assign(window, { __arrays: [color, detail].map((map: any) => ({ kind: map.constructor.name, format: map.format, width: map.image.width, height: map.image.height, depth: map.image.depth, mips: map.mipmaps.length, bytes: map.mipmaps.map((m: any) => m.data.byteLength) })) })
  const flat = (width: number, depth: number) => metric(new THREE.PlaneGeometry(width, depth), width, depth).rotateX(-Math.PI / 2)
  const sizes = uniformArray(ground.layers.map((layer) => layer.size), 'float') as any
  const surface = (at: any, layer: any, grown?: any) => {
    const pick = (map: THREE.Texture) => {
      const node = (texture as any)(map, at).depth(layer)
      return grown ? node.grad(dFdx(grown), dFdy(grown)) : node
    }
    const tone = pick(color).toVar()
    const fine = pick(detail).toVar()
    const material = new THREE.MeshStandardNodeMaterial()
    const tilt = fine.xy.mul(2).sub(1)
    material.colorNode = tone.rgb
    material.roughnessNode = fine.b
    material.aoNode = fine.a
    material.normalNode = (normalMap as any)(vec3(tilt.x, tilt.y.negate(), clamp(float(1).sub(tilt.dot(tilt)), 0.01, 1).sqrt()).mul(0.5).add(0.5))
    return { material, tone, fine }
  }
  const wide = number('lado', 4)
  const step = wide + 0.3
  const middle = (layer: number) => (layer - 3.5) * step
  const chosen = int(clamp(floor(uv().x.div(wide)), 0, 7))
  const smooth = uv().div(sizes.element(chosen))
  add(flat(8 * wide, wide), surface(smooth, chosen, smooth).material, 0, 0, -step * 1.5)
  ground.layers.forEach((layer, i) => {
    const { material, tone, fine } = surface(uv().div(layer.size), int(i))
    add(flat(wide, wide), material, middle(i), 0, -step * 0.5)
    const channels = new THREE.MeshBasicNodeMaterial()
    const third = uv().x.mul(3 / wide)
    channels.colorNode = pow(third.lessThan(1).select(vec3(tone.a), third.lessThan(2).select(vec3(fine.b), vec3(fine.a))), vec3(2.2))
    channels.toneMapped = false
    add(flat(wide, wide * 0.5), channels, middle(i), 0, step * 0.32)
    tag(`${i} ${layer.id} ${layer.size} m`, middle(i) - wide / 2, 0, -step + wide * 0.04)
  })
  const sea = new THREE.MeshPhysicalNodeMaterial({ color: 0x06303a, roughness: 0.06, ior: 1.33 })
  sea.normalNode = (normalMap as any)((texture as any)(water, uv().div(6)), vec2(1, -1))
  add(flat(12, 6), sea, -step * 4 + 6.15, 0, step * 1.62)
  tag('water_n 6 m', -step * 4 + 0.2, 0, step * 1.62 - 2.9)
  const lace = new THREE.MeshStandardNodeMaterial({ roughness: 0.6 })
  const bubbles = (texture as any)(foam, uv().div(3))
  lace.colorNode = mix(vec3(0.02, 0.13, 0.16), vec3(0.9, 0.95, 0.96), uv().x.lessThan(6).select(smoothstep(0.25, 0.7, bubbles.r), bubbles.g))
  add(flat(12, 6), lace, 0.15, 0, step * 1.62)
  tag('foam R | G 3 m', -5.8, 0, step * 1.62 - 2.9)
  const grain = new THREE.MeshBasicNodeMaterial()
  const cells = (texture as any)(noise, uv().div(2.5))
  const quarter = floor(uv().x.div(2.5))
  grain.colorNode = pow(vec3(quarter.lessThan(1).select(cells.r, quarter.lessThan(2).select(cells.g, quarter.lessThan(3).select(cells.b, cells.a)))), vec3(2.2))
  grain.toneMapped = false
  add(flat(10, 6), grain, step * 4 - 5.15, 0, step * 1.62)
  tag('noise R | G | B | A', step * 4 - 10.1, 0, step * 1.62 - 2.9)
  place(new THREE.Vector3(0, 33, 26), new THREE.Vector3(0, 0, 0.6))
}

async function rawDome() {
  const response = await fetch(assetUrl(`sky/${biome}.webp`))
  const picture = new THREE.Texture((await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' })) as any)
  Object.assign(picture, { flipY: false, wrapS: THREE.RepeatWrapping, anisotropy: 4, needsUpdate: true })
  const material = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false })
  const ray = normalize(positionWorld)
  const packed = pow((texture as any)(picture, vec2(atan(ray.z, ray.x).div(Math.PI * 2).add(0.5), float(0.5).sub(asin(clamp(ray.y, -1, 1)).div(Math.PI)))).level(0).rgb, vec3(2.2)).min(0.985)
  material.colorNode = packed.div(packed.oneMinus()).div(skies[biome].scale)
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3600, 64, 32), material)
  dome.renderOrder = -100
  dome.frustumCulled = false
  return dome
}

function lookUp() {
  const azimuth = THREE.MathUtils.degToRad(number('az', skies[biome].sun.azimuth))
  const elevation = THREE.MathUtils.degToRad(number('el', 24))
  const mirror = new THREE.MeshStandardNodeMaterial({ color: 0xffffff, metalness: 1, roughness: 0.02 })
  const chalk = new THREE.MeshStandardNodeMaterial({ color: 0xbfbfbf, roughness: 1 })
  const ahead = new THREE.Vector3(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), -Math.cos(azimuth) * Math.cos(elevation))
  camera.position.set(0, 0, 0)
  camera.lookAt(ahead)
  camera.updateMatrixWorld()
  if (query.has('bolas')) [mirror, chalk].forEach((material, i) => scene.add(new THREE.Mesh(new THREE.SphereGeometry(0.6, 64, 48), material).translateX(0)) && scene.children.at(-1)!.position.copy(camera.localToWorld(new THREE.Vector3(-3.6 + i * 1.5, -1.7, -6))))
}

if (vista === 'parede') await wall()
if (vista === 'chao') await floorStrip()
if (vista === 'ceu') lookUp()

const point = new THREE.Vector3()
stage.onFrame(() => {
  sky.update(climate, camera.position)
  renderer.toneMappingExposure = sky.mood.exposure
  sun.color.copy(uSunColor.value as any)
  sun.intensity = 1
  sun.target.position.copy(rig.position)
  sun.position.copy(rig.position).addScaledVector(uSunDirection.value as any, 40)
  for (const { element, anchor } of tags) {
    point.copy(anchor).project(camera)
    element.style.transform = `translate(${((point.x + 1) / 2) * innerWidth}px, ${((1 - point.y) / 2) * innerHeight}px)`
  }
})
void normalWorld
await stage.start()
