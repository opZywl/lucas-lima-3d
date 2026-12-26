import * as THREE from 'three/webgpu'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { Assets } from '../src/core/assets.ts'
import type { Ctx } from '../src/core/context.ts'
import { Events } from '../src/core/events.ts'
import { uCar, uDelta, uFocus, uNight, uTime } from '../src/core/uniforms.ts'
import type { CarState, Frame, Quality, Tier } from '../src/types.ts'

const query = new URLSearchParams(location.search)
const vec = (name: string, fallback: number[]) => new THREE.Vector3(...((query.get(name)?.split(',').map(Number) ?? fallback) as [number, number, number]))

declare global {
  interface Window {
    __ready?: boolean
    __stage?: Stage
  }
}

export interface Stage extends Ctx {
  sun: THREE.DirectionalLight
  floor: THREE.Mesh
  onFrame(callback: (frame: Frame) => void): void
  start(): Promise<void>
  stats(): { fps: number; ms: number; calls: number; triangles: number; backend: string }
}

export async function createStage(options: { eye?: number[]; at?: number[]; night?: boolean; floor?: number; fov?: number } = {}): Promise<Stage> {
  const night = query.has('night') ? query.get('night') === '1' : !!options.night
  const canvas = document.createElement('canvas')
  document.body.style.cssText = 'margin:0;background:#110f10;overflow:hidden'
  document.body.append(canvas)
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: query.get('gl') === 'webgl' })
  await renderer.init()
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(innerWidth, innerHeight)
  renderer.toneMapping = THREE.AgXToneMapping
  renderer.toneMappingExposure = night ? 1.1 : 1
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(night ? 0x07070a : 0xa9c4dc)
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = night ? 0.12 : 0.55

  const camera = new THREE.PerspectiveCamera(options.fov ?? 45, innerWidth / innerHeight, 0.1, 4000)
  camera.position.copy(vec('eye', options.eye ?? [6, 3, 8]))
  camera.lookAt(vec('at', options.at ?? [0, 0.8, 0]))

  const sun = new THREE.DirectionalLight(night ? 0xbfd0ff : 0xfff1dc, night ? 0.5 : 4)
  sun.position.set(14, 22, 10)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25, near: 1, far: 80 })
  sun.shadow.normalBias = 0.03
  scene.add(sun, sun.target)

  const size = options.floor ?? 200
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new THREE.MeshStandardNodeMaterial({ color: night ? 0x2a2a2c : 0x8b8a86, roughness: 0.9 }))
  floor.receiveShadow = true
  if (size > 0) scene.add(floor)

  const tier = (query.get('tier') as Tier) ?? 'high'
  const quality: Quality = { tier, webgpu: (renderer.backend as any).isWebGPUBackend === true, mobile: false, pixelRatio: 1, samples: 4, shadowSize: 2048, cascades: 3, viewDistance: 900, density: 1, people: 60, reflections: true, ao: true, taa: true, bloom: true }

  const car: CarState = {
    position: new THREE.Vector3(0, 0, 500),
    quaternion: new THREE.Quaternion(),
    velocity: new THREE.Vector3(),
    forward: new THREE.Vector3(0, 0, -1),
    speed: 0,
    steer: 0,
    throttle: 0,
    brake: 0,
    reverse: false,
    rpm: 0.12,
    gear: 1,
    load: 0,
    airborne: false,
    boost: false,
    submerged: 0,
    lights: night,
    wheels: Array.from({ length: 4 }, () => ({ center: new THREE.Vector3(), contactPoint: new THREE.Vector3(), steer: 0, spin: 0, compression: 0, contact: true, surface: 'asphalt' as const, slip: 0 }))
  }

  uNight.value = night ? 1 : 0
  const callbacks: ((frame: Frame) => void)[] = []
  const clock = new THREE.Timer()
  let time = Number(query.get('t') ?? 0)
  let ms = 16
  const step = () => {
    clock.update()
    const dt = Math.min(clock.getDelta(), 0.05)
    time += dt
    ms += (clock.getDelta() * 1000 - ms) * 0.05
    uTime.value = time
    uDelta.value = dt
    uCar.value.copy(car.position)
    uFocus.value.copy(camera.position)
    for (const callback of callbacks) callback({ dt, time })
    renderer.render(scene, camera)
  }
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(innerWidth, innerHeight)
  })

  const stage: Stage = {
    renderer,
    scene,
    camera,
    assets: new Assets(renderer),
    quality,
    events: new Events(),
    ground: { height: () => 0, normal: (_x, _z, out = new THREE.Vector3()) => out.set(0, 1, 0), surface: () => 'asphalt', water: () => -Infinity },
    car,
    climate: { weights: { lucas: night ? 1 : 0, natal: 0, praia: night ? 0 : 1, serra: 0 }, biome: night ? 'lucas' : 'praia', night: night ? 1 : 0, wind: new THREE.Vector3(0.8, 0, 0.35), wet: 0 },
    sun,
    floor,
    onFrame: (callback) => callbacks.push(callback),
    async start() {
      await renderer.compileAsync(scene, camera)
      renderer.setAnimationLoop(step)
      await new Promise((r) => setTimeout(r, 300))
      window.__ready = true
    },
    stats: () => ({ fps: Math.round(1000 / ms), ms: Number(ms.toFixed(2)), calls: renderer.info.render.drawCalls, triangles: renderer.info.render.triangles, backend: quality.webgpu ? 'webgpu' : 'webgl' })
  }
  window.__stage = stage
  return stage
}
