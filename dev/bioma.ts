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
const engine = await Engine.create({ canvas, start: [spot[0], spot[1]], first: (query.get('sky') as BiomeId) ?? 'lucas', webgl: query.get('gl') === 'webgl', tier: (query.get('tier') as Tier) ?? 'high' })
const { ctx } = engine
const lift = (p: number[]) => new THREE.Vector3(p[0], p.length > 3 || query.has('abs') ? p[1] : p[1], p[2])
ctx.camera.position.copy(lift(eye))
ctx.camera.fov = Number(query.get('fov') ?? 45)
ctx.camera.lookAt(lift(at))
ctx.camera.updateProjectionMatrix()
await Promise.all((['lucas', 'natal', 'praia', 'serra'] as BiomeId[]).map((id) => (engine.climate.weights[id] > 0 ? engine.sky.load(id) : null)))
for (const id of ids) await engine.addBiome(id)
const exposure = Number(query.get('exposure') ?? 1)
const controls = new OrbitControls(ctx.camera, canvas)
controls.target.copy(lift(at))
controls.update()
engine.focus.set(spot[0], engine.ground.height(spot[0], spot[1]), spot[1])
ctx.car.position.copy(engine.focus).add(new THREE.Vector3(0, 500, 0))
addEventListener('resize', () => engine.resize())

const timer = new THREE.Timer()
let frames = 0
let clock = 0
ctx.renderer.setAnimationLoop(() => {
  timer.update()
  const dt = Math.min(timer.getDelta(), 0.05)
  engine.step(dt)
  frames++
  clock += timer.getDelta()
  if (frames === 24) (window as any).__ready = true
})
Object.assign(window, {
  __engine: engine,
  __stats: () => ({ backend: ctx.quality.webgpu ? 'webgpu' : 'webgl', fps: Math.round(1 / engine.average), calls: ctx.renderer.info.render.drawCalls, triangles: ctx.renderer.info.render.triangles, weights: engine.climate.weights, memory: ctx.renderer.info.memory })
})
void clock
