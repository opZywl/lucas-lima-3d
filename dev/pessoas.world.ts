import { Vector3 } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Engine } from '../src/core/engine.ts'
import { People, type PeoplePlan, type PoseId } from '../src/people/index.ts'
import type { BiomeId, Tier } from '../src/types.ts'

const query = new URLSearchParams(location.search)
const number = (name: string, fallback: number) => Number(query.get(name) ?? fallback)
const list = (name: string, fallback: number[]) => query.get(name)?.split(',').map(Number) ?? fallback

const biome = (query.get('biome') ?? 'lucas') as BiomeId
const canvas = document.createElement('canvas')
document.body.style.cssText = 'margin:0;background:#110f10;overflow:hidden'
canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%'
document.body.append(canvas)

const [cx, cz] = list('pos', { lucas: [0, 0], natal: [0, -330], praia: [20, 310], serra: [-318, 0] }[biome])
const engine = await Engine.create({ canvas, start: [cx, cz], first: biome, webgl: query.get('gl') === 'webgl', tier: (query.get('tier') as Tier) ?? 'high' })
const { ctx } = engine
if (query.get('raw') === '1') {
  const loader = new GLTFLoader()
  const packed = ctx.assets.gltf.bind(ctx.assets)
  ctx.assets.gltf = (path: string) => (path.startsWith('people/') ? loader.loadAsync(`/blender/out/${path}`) : packed(path)) as any
}
await engine.sky.load(biome)
for (const id of (query.get('id') ?? '').split(',').filter(Boolean)) await engine.addBiome(id)

const place = (p: number[]) => new Vector3(cx + p[0], engine.ground.height(cx + p[0], cz + p[2]) + p[1], cz + p[2])
const eye = place(list('eye', [0, 1.7, 9]))
const at = place(list('at', [0, 1, 0]))
engine.focus.copy(place([0, 0, 0]))
ctx.car.position.copy(engine.focus).add(new Vector3(0, 500, 0))

const ring = (w: number, d: number): [number, number][] => [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, z]) => [cx + x, cz + z])
const poses: PoseId[] = ['idle', 'talk', 'listen', 'phone', 'call', 'photo', 'wave', 'cheer', 'clap', 'sitGround', 'dance', 'lie']
const plan: PeoplePlan = {
  walks: [
    { path: ring(7, 5), loop: true, count: number('walkers', 24), biome },
    { path: ring(16, 11), loop: true, count: number('walkers', 24), biome }
  ],
  spots: poses.map((pose, i) => ({ at: [cx + (i % 6) * 1.8 - 4.5, NaN, cz + Math.floor(i / 6) * -2.4 + 1], yaw: pose === 'talk' ? Math.PI * 1.5 : pose === 'listen' ? Math.PI / 2 : Math.PI, pose, biome }))
}
const people = query.get('people') === '0' ? null : await People.create(ctx, plan)
if (people) await engine.warm(ctx.scene.getObjectByName('people')!)

const spin = number('spin', 0)
const step = number('step', 0)
let clock = 0
let frames = 0
let last = performance.now()
engine.onFrame((frame) => {
  clock += frame.dt
  const turn = spin * clock
  const dx = eye.x - at.x
  const dz = eye.z - at.z
  ctx.camera.position.set(at.x + dx * Math.cos(turn) + dz * Math.sin(turn), eye.y, at.z - dx * Math.sin(turn) + dz * Math.cos(turn))
  ctx.camera.fov = number('fov', 45)
  ctx.camera.lookAt(at)
  ctx.camera.updateProjectionMatrix()
  people?.update(frame)
})
ctx.renderer.setAnimationLoop(() => {
  const now = performance.now()
  engine.step(step || Math.min((now - last) / 1000, 0.05))
  last = now
  if (++frames === number('frames', 40)) {
    if (query.has('hold')) ctx.renderer.setAnimationLoop(null)
    Object.assign(window, { __ready: true })
  }
})
Object.assign(window, { __engine: engine, __people: people, __report: () => ({ people: people?.bodies().length ?? 0, calls: ctx.renderer.info.render.drawCalls, triangles: ctx.renderer.info.render.triangles, backend: ctx.quality.webgpu ? 'webgpu' : 'webgl', average: Math.round(engine.average * 1000) }) })
