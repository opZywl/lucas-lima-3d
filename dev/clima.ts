import * as THREE from 'three/webgpu'
import { Events } from '../src/core/events'
import { Input } from '../src/input/input'
import { loadPortfolio } from '../src/portfolio/data'
import type { BiomeId, Tier } from '../src/types'
import { Ui, detectLang } from '../src/ui/ui'
import { Weather } from '../src/weather/weather'
import { World } from '../src/world/world'

type Triple = [number, number, number]

const canvas = document.querySelector('canvas')!
const root = document.querySelector<HTMLElement>('#ui')!
const bench = document.querySelector<HTMLElement>('#bench')!
const query = new URLSearchParams(location.search)
const events = new Events()
const lang = detectLang()
const portfolio = await loadPortfolio()
const ui = new Ui({ root, events, portfolio, lang, touch: false })
const input = new Input({ target: canvas, root: ui.element, events, touch: false, lang })
ui.attach(input)

const spot = query.get('at')?.split(',').map(Number)
const world = await World.create({
  canvas,
  events,
  ui,
  input,
  portfolio,
  webgl: query.get('gl') === 'webgl',
  tier: (query.get('tier') as Tier | null) ?? 'high',
  at: spot ? { x: spot[0], z: spot[1], yaw: ((spot[2] ?? 0) * Math.PI) / 180, biome: (query.get('biome') as BiomeId | null) ?? undefined } : undefined,
  progress: () => {}
})
const { engine } = world
const { ctx } = engine
const weather = await Weather.create(ctx, engine)
for (const biome of engine.biomes.values()) weather.add(biome)
void world.regions.invite((biome) => weather.add(biome))

const pose = { on: false, eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 45, ride: null as number[] | null }
const across = new THREE.Vector3()
let spent = 0
world.parts.push(
  {
    update() {
      if (!pose.on) return
      if (pose.ride) {
        const [back, up, aside, ahead] = pose.ride
        const { position, forward } = ctx.car
        across.set(-forward.z, 0, forward.x).normalize()
        pose.eye.copy(position).addScaledVector(forward, -back).addScaledVector(across, aside)
        pose.eye.y = Math.max(position.y + up, engine.ground.height(pose.eye.x, pose.eye.z) + 0.4)
        pose.at.copy(position).addScaledVector(forward, ahead)
        pose.at.y += 0.6
      }
      engine.pipeline.fade.value = 1
      ctx.camera.position.copy(pose.eye)
      ctx.camera.fov = pose.fov
      ctx.camera.up.set(0, 1, 0)
      ctx.camera.lookAt(pose.at)
      ctx.camera.updateProjectionMatrix()
    }
  },
  {
    update(frame) {
      const start = performance.now()
      weather.update(frame)
      spent += (performance.now() - start - spent) * 0.05
    }
  }
)

const timber = new THREE.MeshStandardNodeMaterial({ color: '#3a2415', roughness: 0.8 })
const iron = new THREE.MeshStandardNodeMaterial({ color: '#1d1c1e', roughness: 0.5, metalness: 0.7 })
const stone = new THREE.MeshStandardNodeMaterial({ color: '#6d6a64', roughness: 0.9 })
const prop = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, turn: Triple = [0, 0, 0]) => {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.rotation.set(...turn)
  mesh.castShadow = mesh.receiveShadow = true
  ctx.scene.add(mesh)
  return mesh
}

function stage(x: number, z: number, turn = 0, kit = 'all') {
  const points: any[] = []
  const lights: any[] = []
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const place = (a: number, b: number): Triple => {
    const px = x + a * c + b * s
    const pz = z - a * s + b * c
    return [px, engine.ground.height(px, pz), pz]
  }
  const wants = (name: string) => kit === 'all' || kit.split(',').includes(name)
  if (wants('fire')) {
    for (const [a, b] of [[-5, 0], [5, 0], [-5, -7], [5, -7]]) {
      const [px, py, pz] = place(a, b)
      prop(new THREE.CylinderGeometry(0.055, 0.07, 2.1, 8), timber, px, py + 1.05, pz)
      prop(new THREE.CylinderGeometry(0.13, 0.07, 0.3, 10, 1, true), iron, px, py + 2.1, pz)
      points.push({ name: 'fire', at: [px, py + 2.18, pz], yaw: 0, size: 0.35 })
    }
    for (const [a, b] of [[-2.7, -2.5], [2.7, -2.5]]) {
      const [px, py, pz] = place(a, b)
      prop(new THREE.CylinderGeometry(0.42, 0.22, 0.42, 14, 1, true), iron, px, py + 0.95, pz)
      prop(new THREE.CylinderGeometry(0.07, 0.3, 0.8, 8), iron, px, py + 0.4, pz)
      points.push({ name: 'fire', at: [px, py + 1.02, pz], yaw: 0, size: 0.7 })
    }
    const [px, py, pz] = place(0, -9)
    for (let i = 0; i < 7; i++) prop(new THREE.CylinderGeometry(0.09, 0.11, 1.5, 7), timber, px + Math.cos(i * 0.9) * 0.3, py + 0.35, pz + Math.sin(i * 0.9) * 0.3, [0.9 * Math.sin(i * 0.9), 0, -0.9 * Math.cos(i * 0.9)])
    for (let i = 0; i < 11; i++) prop(new THREE.IcosahedronGeometry(0.24, 1), stone, px + Math.cos(i * 0.571) * 1.15, py + 0.1, pz + Math.sin(i * 0.571) * 1.15)
    points.push({ name: 'fire', at: [px, py + 0.25, pz], yaw: 0, size: 1.4 })
  }
  if (wants('smoke')) {
    for (const [a, b, size] of [[-9, -12, 0.6], [9.5, -13, 0.9]]) {
      const [px, py, pz] = place(a, b)
      prop(new THREE.BoxGeometry(0.9, 5, 0.9), stone, px, py + 2.5, pz)
      points.push({ name: 'smoke', at: [px, py + 5.05, pz], yaw: 0, size })
    }
  }
  if (wants('flag')) {
    const looks: [number, number, string, string, number, number, string?][] = [
      [-7.5, -4, 'flag', '#8c2f2b', 2.2, 1.35, 'dot'],
      [7.5, -4, 'pennant', '#c9a24a', 2.8, 0.8],
      [-7.5, -10, 'pennant', '#2e5a55', 2.6, 0.75],
      [7.5, -10, 'flag', '#23333f', 2.4, 1.4, 'dot'],
      [-2.2, -13, 'banner', '#7a2a26', 1.1, 2.8, 'dot'],
      [2.2, -13, 'banner', '#28453f', 1.1, 2.8, 'dot']
    ]
    for (const [a, b, style, color, width, height, emblem] of looks) {
      const [px, py, pz] = place(a, b)
      const tall = style === 'banner' ? 3.6 : 4.6
      prop(new THREE.CylinderGeometry(0.04, 0.06, tall + 0.2, 8), timber, px - (style === 'banner' ? 0.7 * c : 0), py + tall / 2, pz + (style === 'banner' ? 0.7 * s : 0))
      if (style === 'banner') prop(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 8), timber, px, py + tall, pz, [0, turn, Math.PI / 2])
      points.push({ name: 'flag', at: [px, py + tall, pz], yaw: turn, style, color, width, height, emblem })
    }
  }
  if (wants('fountain')) {
    const [px, py, pz] = place(0, 6)
    prop(new THREE.CylinderGeometry(1.9, 2.05, 0.6, 32, 1, true), stone, px, py + 0.3, pz)
    prop(new THREE.CylinderGeometry(1.9, 1.9, 0.02, 32), stone, px, py + 0.35, pz)
    prop(new THREE.CylinderGeometry(0.12, 0.3, 0.9, 12), stone, px, py + 0.45, pz)
    points.push({ name: 'fountain', at: [px, py + 0.92, pz], yaw: 0 })
  }
  if (wants('lamp')) {
    for (const [a, b] of [[-11, -2], [11, -2], [-11, 6], [11, 6]]) {
      const [px, py, pz] = place(a, b)
      prop(new THREE.CylinderGeometry(0.05, 0.07, 3, 8), iron, px, py + 1.5, pz)
      lights.push({ at: [px, py + 3, pz], color: '#ffd9a0', power: 60, reach: 12 })
    }
  }
  weather.add({ id: 'palco', data: { points, lights } } as any)
}

const looks = query.get('palco')
if (looks) {
  const [x, z, turn] = (query.get('onde') ?? `${ctx.car.position.x},${ctx.car.position.z - 12},0`).split(',').map(Number)
  stage(x, z, ((turn ?? 0) * Math.PI) / 180, looks)
}

const every: Record<string, THREE.Object3D[]> = {
  snow: [weather.snow.mesh],
  motes: [weather.motes.mesh],
  leaves: [weather.leaves.mesh],
  mist: [weather.mist.mesh],
  fireflies: [weather.fireflies.mesh],
  fire: [weather.fire.flames],
  embers: [weather.fire.embers],
  halos: [weather.glow.halos],
  pools: [weather.glow.pools],
  smoke: [weather.smoke.mesh],
  fountain: [weather.fountains.jets, weather.fountains.drops],
  flags: [weather.flags.mesh],
  falls: [weather.falls.group],
  spray: weather.spray.mesh ? [weather.spray.mesh] : [],
  car: [weather.burst.puffs, weather.burst.bits, weather.ripples.mesh],
  tracks: [weather.tracks.mesh],
  aurora: [weather.aurora.mesh],
  meteor: [weather.meteor.mesh]
}
const shown = new Set(query.get('only')?.split(',') ?? Object.keys(every))
const layers = () => {
  for (const [name, meshes] of Object.entries(every)) for (const mesh of meshes) mesh.traverse((child) => child.layers.set(shown.has(name) ? 0 : 31))
}
layers()
const drawBench = () => {
  bench.replaceChildren(
    ...Object.keys(every).map((name) => {
      const button = document.createElement('button')
      button.textContent = name
      button.className = shown.has(name) ? 'on' : ''
      button.onclick = () => {
        if (shown.has(name)) shown.delete(name)
        else shown.add(name)
        layers()
        drawBench()
      }
      return button
    }),
    ...(['spark', 'goal', 'lap'] as const).map((kind) => {
      const button = document.createElement('button')
      button.textContent = `celebrate ${kind}`
      button.onclick = () => party(kind)
      return button
    })
  )
}
const party = (kind: 'spark' | 'goal' | 'lap', ahead = 5, up = 1.6) => weather.celebrate(ctx.car.position.clone().addScaledVector(ctx.car.forward, ahead).add(new THREE.Vector3(0, up, 0)), kind)
if (query.has('bancada')) {
  bench.hidden = false
  drawBench()
}

await engine.pipeline.compile(ctx.scene)
for (let i = 0; i < 3; i++) engine.step(1 / 60)
world.run()
ui.progress(1)
ui.ready()
if (query.has('go')) ui.start()
if (query.has('limpo')) root.style.display = 'none'

const look = (eye: Triple | null, at?: Triple, fov = 45) => {
  pose.on = !!eye
  pose.ride = null
  if (!eye || !at) return
  pose.eye.set(...eye)
  pose.at.set(...at)
  pose.fov = fov
}
const go = async (x: number, z: number, yaw = 0) => {
  const share = engine.climate.sample(x, z, { lucas: 0, natal: 0, praia: 0, serra: 0 })
  for (const id of Object.keys(share) as BiomeId[]) if (share[id] > 0.001) await engine.sky.load(id)
  world.vehicle.respawn({ x, z, yaw: (yaw * Math.PI) / 180 })
  world.physics.update(1 / 60)
  engine.climate.settle(x, z)
  world.rig.snap(ctx.car)
}
const chase = (back: number, up: number, aside = 0, ahead = 0, fov = 45) => {
  const { position, forward } = ctx.car
  const side = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0))
  const eye = position.clone().addScaledVector(forward, -back).addScaledVector(side, aside)
  eye.y = Math.max(eye.y + up, engine.ground.height(eye.x, eye.z) + 0.4)
  const at = position.clone().addScaledVector(forward, ahead)
  look(eye.toArray() as Triple, [at.x, at.y + 0.7, at.z], fov)
}
const ride = (back: number, up: number, aside = 0, ahead = 0, fov = 50) => {
  pose.on = true
  pose.ride = [back, up, aside, ahead]
  pose.fov = fov
}
const cost = async (names: string[] | null = null, frames = 70) => {
  const { renderer } = ctx
  renderer.setAnimationLoop(null)
  const queue = (renderer.backend as any).device?.queue
  const chosen = names ? names.flatMap((name) => every[name]) : [weather.group]
  const saved = chosen.map((mesh) => mesh.parent!)
  const settle = async () => {
    if (queue) await queue.onSubmittedWorkDone()
    else {
      const gl = (renderer.backend as any).gl
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    }
  }
  const step = async () => {
    const start = performance.now()
    engine.step(1 / 60)
    await settle()
    return performance.now() - start
  }
  const on: number[] = []
  const off: number[] = []
  let calls = [0, 0]
  for (let i = 0; i < frames; i++) {
    const active = i % 2 === 0
    chosen.forEach((mesh, k) => (active ? saved[k].add(mesh) : saved[k].remove(mesh)))
    await step()
    const spentNow = await step()
    if (i > 5) (active ? on : off).push(spentNow)
    calls[active ? 0 : 1] = renderer.info.render.drawCalls
  }
  chosen.forEach((mesh, k) => saved[k].add(mesh))
  const middle = (list: number[]) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)]
  const result = { on: +middle(on).toFixed(2), off: +middle(off).toFixed(2), gpu: +(middle(on) - middle(off)).toFixed(2), calls: calls[0] - calls[1], cpu: +spent.toFixed(3) }
  world.run()
  return result
}

Object.assign(window, { __world: world, __weather: weather, __look: look, __go: go, __chase: chase, __ride: ride, __cost: cost, __party: party, __stage: stage, __show: (names: string[]) => (shown.clear(), names.forEach((name) => shown.add(name)), layers()), __THREE: THREE, __ready: true })
