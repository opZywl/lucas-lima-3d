import * as THREE from 'three/webgpu'
import { mix, positionLocal, smoothstep, uv, vec3 } from 'three/tsl'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { CarVisual } from '../src/car/visual.ts'
import type { Side } from '../src/car/visual_signals.ts'
import { uNight, uSunDirection, uWeights, uWet, uWind } from '../src/core/uniforms.ts'
import { Sky } from '../src/sky/sky.ts'
import type { BiomeId, Surface } from '../src/types.ts'
import { BIOMES } from '../src/types.ts'
import layout from '../shared/layout.json'
import spec from '../shared/car.json'
import { createStage } from './stage.ts'

const query = new URLSearchParams(location.search)
const number = (name: string, fallback: number) => Number(query.get(name) ?? fallback)
const VIEWS: Record<string, [number[], number[], number]> = {
  front34: [[-3.6, 1.35, -4.6], [0, 0.78, -0.15], 50],
  front34r: [[3.6, 1.35, -4.6], [0, 0.78, -0.15], 50],
  low: [[-2.7, 0.45, -3.9], [0, 0.8, -0.5], 42],
  side: [[-7.2, 1.15, 0.02], [0, 0.92, 0.02], 55],
  sider: [[7.2, 1.15, 0.02], [0, 0.92, 0.02], 55],
  rear34: [[-3.5, 1.7, 4.5], [0, 0.85, 0.3], 50],
  rear34r: [[3.5, 1.7, 4.5], [0, 0.85, 0.3], 50],
  rear: [[0, 1.35, 7.2], [0, 0.95, 0], 58],
  front: [[0, 1.1, -7.2], [0, 0.9, 0], 58],
  chase: [[0, 2.9, 7.4], [0, 1, 0], 40],
  top34: [[-3, 4.6, -3.4], [0, 0.9, 0.1], 50],
  top: [[0.01, 8.5, 0], [0, 0, 0], 55],
  grille: [[-0.9, 0.98, -3.6], [-0.1, 0.86, -1.9], 60],
  headlight: [[-1.15, 0.95, -2.75], [-0.58, 0.88, -1.93], 70],
  door: [[-2.6, 1.15, -0.5], [-0.8, 0.95, 0.05], 50],
  handle: [[-1.55, 1.1, 0.05], [-0.82, 0.98, 0.28], 60],
  tail: [[-1.25, 0.98, 2.9], [-0.6, 0.88, 1.85], 55],
  gate: [[-0.5, 1.15, 4.2], [0, 0.95, 1.85], 55],
  wheel: [[-2.1, 0.55, -1.75], [-0.9, 0.44, -1.3], 60],
  arch: [[-1.75, 0.3, -0.35], [-0.75, 0.62, -1.25], 40],
  under: [[-1.9, 0.12, -2.9], [0.1, 0.45, -0.4], 35],
  cargo_a: [[-2.9, 3, -3.3], [0, 1.75, 0.4], 52],
  cargo_b: [[2.7, 3.1, 4], [0, 1.75, 0.5], 52],
  nose: [[-1.5, 1.35, -4.3], [0, 0.98, -1.6], 62],
  inside: [[-1.05, 1.5, -0.05], [0.15, 1.05, -0.55], 24],
  driver: [[-0.38, 1.5, 0.12], [-0.2, 1.18, -0.8], 20],
  dash: [[-0.38, 1.42, -0.02], [-0.3, 1.1, -0.55], 32],
  rack: [[-1.9, 2.5, -1.7], [0, 1.8, 0.3], 40],
  step: [[-2, 0.75, 0.9], [-0.85, 0.5, 0], 40],
  bumper: [[-0.9, 0.85, -3.4], [0, 0.62, -2], 50],
  rbumper: [[-0.9, 0.8, 3.4], [0, 0.62, 1.9], 50],
  mirror: [[-1.7, 1.45, -1.6], [-0.93, 1.22, -0.62], 60],
  wiper: [[-0.95, 1.6, -2.35], [-0.08, 1.35, -0.78], 50],
  game: [[0.6, 2.7, 6.6], [0, 1.1, -1], 28],
  far: [[-9, 3.4, 14], [0, 0.8, 0], 42]
}
const [eye, at, lens] = VIEWS[query.get('view') ?? 'front34'] ?? VIEWS.front34
const fieldOf = (focal: number, aspect: number) => THREE.MathUtils.radToDeg(2 * Math.atan(18 / (focal * 0.86) / aspect))
const biome = BIOMES.find((id) => id === query.get('biome'))
const night = query.has('night') ? query.get('night') === '1' : biome === 'lucas' || biome === 'natal'
const stage = await createStage({ eye, at, night, fov: fieldOf(lens, innerWidth / innerHeight) })
const { scene, camera, renderer, climate, car, sun, floor, quality } = stage
camera.near = 0.03
camera.updateProjectionMatrix()

for (const id of BIOMES) climate.weights[id] = id === (biome ?? (query.get('cargo') as BiomeId) ?? 'lucas') ? 1 : 0
climate.biome = (query.get('cargo') as BiomeId) ?? biome ?? 'lucas'
climate.night = number('dark', night ? 1 : 0)
climate.wet = number('wet', 0)
uNight.value = climate.night
uWet.value = climate.wet
uWind.value.set(0.8, 0, 0.35)
uWeights.value.set(climate.weights.lucas, climate.weights.natal, climate.weights.praia, climate.weights.serra)

const studio = () => {
  const room = new THREE.Scene()
  const level = night ? 0.16 : 1
  const shell = new THREE.Mesh(new THREE.SphereGeometry(40, 48, 24), new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide }))
  ;(shell.material as any).colorNode = mix(vec3(0.035), vec3(0.16), smoothstep(-0.05, 0.55, (positionLocal as any).normalize().y)).mul(level)
  room.add(shell)
  const box = (w: number, h: number, power: number, place: number[], aim: number[]) => {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }))
    const edge = (uv() as any).sub(0.5).abs().mul(2)
    ;(panel.material as any).colorNode = vec3(1, 1, 1.02).mul(power * level).mul(smoothstep(1, 0.72, edge.x)).mul(smoothstep(1, 0.6, edge.y)).add(0.05 * level)
    panel.position.set(place[0], place[1], place[2])
    panel.lookAt(aim[0], aim[1], aim[2])
    room.add(panel)
  }
  box(5, 13, 9, [0, 8, 0.5], [0, 0, 0.5])
  box(16, 2.2, 13, [-10, 3.4, 0], [0, 0.9, 0])
  box(16, 1.4, 7, [10, 4.4, 0], [0, 0.9, 0])
  box(5, 3, 9, [-6, 3.4, -10], [0, 0.8, 0])
  box(3, 4, 5, [7, 4, -9], [0, 0.8, 0])
  box(10, 1.4, 7, [0, 4.6, 11], [0, 0.8, 0])
  const maker = new THREE.PMREMGenerator(renderer)
  const map = maker.fromScene(room, 0, 0.1, 100, { size: 512 } as any).texture
  maker.dispose()
  return map
}

let sky: Sky | null = null
if (biome) {
  sky = await Sky.create(renderer, quality, layout as any, biome)
  sky.update(climate, camera.position)
  scene.environment = null
  ;(scene as any).environmentNode = sky.environment
  scene.background = null
  scene.add(sky.dome)
  sun.color.copy(sky.sunColor)
  sun.intensity = 1
  sun.position.copy(sky.sunDirection).multiplyScalar(40)
  renderer.toneMappingExposure = sky.mood.exposure
  const tone: Record<BiomeId, [number, number]> = { lucas: [0x131214, 0.35], natal: [0xd8e0ea, 0.85], praia: [0xcdb58c, 0.95], serra: [0x5d4c36, 0.95] }
  floor.material = new THREE.MeshStandardNodeMaterial({ color: tone[biome][0], roughness: tone[biome][1] })
} else {
  scene.environment = studio()
  scene.environmentIntensity = 1
  scene.background = null
  const wall = new THREE.Mesh(new THREE.SphereGeometry(180, 48, 24), new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false }))
  ;(wall.material as any).colorNode = mix(vec3(0.075), vec3(0.24), smoothstep(-0.02, 0.32, (positionLocal as any).normalize().y).oneMinus()).mul(night ? 0.05 : 1)
  scene.add(wall)
  floor.material = new THREE.MeshStandardNodeMaterial({ color: night ? 0x17171a : 0x5b5a58, roughness: 0.42 })
  sun.intensity = night ? 0.06 : 1.7
  sun.position.set(-7, 14, -8)
  uSunDirection.value.copy(sun.position).normalize()
  renderer.toneMappingExposure = 1
}
Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 90 })
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.bias = -0.0002
sun.shadow.normalBias = 0.012
sun.shadow.radius = 2.4

car.position.set(0, 0, 0)
const flex = number('flex', 0)
const lift = [flex, -flex * 0.8, -flex * 0.8, flex]
const surface = (query.get('surface') as Surface) ?? 'asphalt'
car.wheels.forEach((wheel, i) => {
  const [x, y, z] = spec.wheels.centers[i]
  wheel.center.set(x, y + lift[i], z)
  wheel.contactPoint.set(x, lift[i], z)
  wheel.steer = i < 2 ? number('steer', 0) : 0
  wheel.spin = number('roll', 0.35) + i * 0.4
  wheel.surface = surface
})
car.steer = number('steer', 0)
car.brake = number('brake', 0)
car.reverse = query.get('reverse') === '1'
car.lights = query.get('lights') === '1' || night
car.boost = query.get('boost') === '1'
car.rpm = number('rpm', 0.14)
const pace = number('speed', 0)
car.velocity.set(0, 0, -pace)
car.speed = pace

const visual = await CarVisual.create(stage)
scene.add(visual.group)
if (query.has('blink')) visual.blink(query.get('blink') as Side)
if (query.get('courtesy') === '1') visual.interior(true)
const dirt = number('dirt', 0)
const grime = { mud: number('mud', biome === 'serra' ? dirt : 0), sand: number('sand', biome === 'praia' ? dirt : 0), snow: number('snow', biome === 'natal' ? dirt : 0), damp: number('damp', 0) }

const controls = new OrbitControls(camera, renderer.domElement)
controls.target.set(at[0], at[1], at[2])
controls.update()
const turntable = query.get('spin') === '1'
const roll = (dt: number) => {
  if (pace) for (const wheel of car.wheels) wheel.spin += (pace / 0.42) * dt
}
stage.onFrame((frame) => {
  if (Object.values(grime).some((value) => value > 0)) visual.dirt.set(grime)
  roll(frame.dt)
  if (turntable) {
    const angle = frame.time * 0.32
    const reach = Math.hypot(eye[0] - at[0], eye[2] - at[2])
    camera.position.set(at[0] + Math.sin(angle) * reach, eye[1], at[2] + Math.cos(angle) * reach)
    camera.lookAt(at[0], at[1], at[2])
  }
  sky?.update(climate, camera.position)
  visual.update(frame)
})
Object.assign(window, { __car: { visual, stage, car, climate } })
await stage.start()

const sheet = query.get('sheet')?.split(',').filter((name) => VIEWS[name])
if (sheet?.length) {
  const cols = number('cols', Math.ceil(Math.sqrt(sheet.length)))
  const rows = Math.ceil(sheet.length / cols)
  const width = Math.floor(innerWidth / cols)
  const height = Math.floor(innerHeight / rows)
  const eyes = sheet.map((name) => {
    const [from, to, focal] = VIEWS[name]
    const lensed = new THREE.PerspectiveCamera(fieldOf(focal, width / height), width / height, 0.03, 4000)
    lensed.position.set(from[0], from[1], from[2])
    lensed.lookAt(to[0], to[1], to[2])
    lensed.updateMatrixWorld()
    return lensed
  })
  const clock = new THREE.Timer()
  let time = 0
  renderer.setAnimationLoop(() => {
    clock.update()
    const dt = Math.min(clock.getDelta(), 0.05)
    time += dt
    visual.dirt.set(grime)
    roll(dt)
    visual.update({ dt, time })
    renderer.setScissorTest(false)
    renderer.autoClear = true
    renderer.clear()
    renderer.autoClear = false
    renderer.setScissorTest(true)
    eyes.forEach((lensed, i) => {
      const x = (i % cols) * width
      const y = Math.floor(i / cols) * height
      renderer.setViewport(x, y, width - 2, height - 2)
      renderer.setScissor(x, y, width - 2, height - 2)
      renderer.render(scene, lensed)
    })
  })
}
