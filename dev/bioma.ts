import * as THREE from 'three/webgpu'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { Engine } from '../src/core/engine.ts'
import type { BiomeId, Tier } from '../src/types.ts'

const query = new URLSearchParams(location.search)
const ids = (query.get('id') ?? '').split(',').filter(Boolean)
const numbers = (name: string, fallback: number[]) => query.get(name)?.split(',').map(Number) ?? fallback
const eye = numbers('eye', [0, 40, 60])
const at = numbers('at', [0, 14, 0])
const spot = numbers('focus', [at[0], at[2]])

const canvas = document.querySelector('canvas')!
const engine = await Engine.create({ canvas, start: [spot[0], spot[1]], first: (query.get('sky') as BiomeId) ?? 'lucas', webgl: query.get('gl') === 'webgl', tier: (query.get('tier') as Tier) ?? 'high', quality: Object.fromEntries((query.get('off') ?? '').split(',').filter(Boolean).map((name) => [name, false])) })
const { ctx } = engine
const lift = (p: number[]) => new THREE.Vector3(p[0], p.length > 3 || query.has('abs') ? p[1] : p[1], p[2])
ctx.camera.position.copy(lift(eye))
ctx.camera.fov = Number(query.get('fov') ?? 45)
ctx.camera.lookAt(lift(at))
ctx.camera.updateProjectionMatrix()
await Promise.all((['lucas', 'natal', 'praia', 'serra'] as BiomeId[]).map((id) => (engine.climate.weights[id] > 0 ? engine.sky.load(id) : null)))
for (const id of ids) await engine.addBiome(id)
if (query.has('plants')) {
  const [{ Vegetation }, { loadPlacements }] = await Promise.all([import('../src/vegetation/vegetation.ts'), import('../src/vegetation/placements.ts')])
  const plants = await Vegetation.create(ctx, await loadPlacements(ctx), { snow: (x: number, z: number) => engine.ground.snow(x, z) } as any)
  ctx.scene.add(plants.group)
  engine.onFrame((frame) => plants.update(frame))
}
const exposure = Number(query.get('exposure') ?? 1)
const controls = new OrbitControls(ctx.camera, canvas)
controls.target.copy(lift(at))
controls.update()
engine.focus.set(spot[0], engine.ground.height(spot[0], spot[1]), spot[1])
ctx.car.position.copy(engine.focus).add(new THREE.Vector3(0, 500, 0))
addEventListener('resize', () => engine.resize())

const timer = new THREE.Timer()
let frames = 0
let watching: ((ms: number) => void) | null = null
let watch: THREE.GPUTimer | null = null
let clock = 0
ctx.renderer.setAnimationLoop(() => {
  timer.update()
  const dt = Math.min(timer.getDelta(), 0.05)
  if (watching) {
    watch ??= new THREE.GPUTimer(ctx.renderer)
    watch.begin()
    engine.step(dt)
    void watch.end().then((result) => result && watching?.(result.delta))
  } else engine.step(dt)
  frames++
  clock += timer.getDelta()
  if (frames === 24) (window as any).__ready = true
})
const look = async (from: number[], to: number[], near?: number[], fov = 45) => {
  const place = near ?? [to[0], to[2]]
  engine.focus.set(place[0], engine.ground.height(place[0], place[1]), place[1])
  engine.climate.settle(place[0], place[1])
  await Promise.all((['lucas', 'natal', 'praia', 'serra'] as BiomeId[]).map((id) => (engine.climate.weights[id] > 0 ? engine.sky.load(id) : null)))
  ctx.camera.position.set(from[0], from[1], from[2])
  ctx.camera.fov = fov
  ctx.camera.updateProjectionMatrix()
  controls.target.set(to[0], to[1], to[2])
  controls.update()
  const start = frames
  await new Promise<void>((done) => {
    const wait = () => (frames > start + 40 ? done() : setTimeout(wait, 30))
    wait()
  })
}
const cost = async (samples = 40) => {
  const spent: number[] = []
  watching = (ms) => spent.push(ms)
  while (spent.length < samples) await new Promise((done) => setTimeout(done, 20))
  watching = null
  spent.sort((x, y) => x - y)
  return { half: +spent[samples >> 1].toFixed(2), least: +spent[2].toFixed(2), most: +spent[samples - 3].toFixed(2) }
}
Object.assign(window, {
  __cost: cost,
  __look: look,
  __engine: engine,
  __stats: () => ({ backend: ctx.quality.webgpu ? 'webgpu' : 'webgl', fps: Math.round(1 / engine.average), calls: ctx.renderer.info.render.drawCalls, triangles: ctx.renderer.info.render.triangles, weights: engine.climate.weights, memory: ctx.renderer.info.memory })
})
void clock
