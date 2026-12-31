import * as THREE from 'three/webgpu'
import { Engine } from '../src/core/engine.ts'
import { PAINT } from '../src/terrain/maps.ts'
import type { BiomeId, Tier } from '../src/types.ts'
import { Grass } from '../src/vegetation/grass.ts'
import { loadPlacements } from '../src/vegetation/placements.ts'
import { Vegetation } from '../src/vegetation/vegetation.ts'

export async function world(query: URLSearchParams) {
  const numbers = (name: string, fallback: number[]) => query.get(name)?.split(',').map(Number) ?? fallback
  const [fx, fz] = numbers('focus', [-300, 60])
  const canvas = document.createElement('canvas')
  document.body.style.cssText = 'margin:0;background:#110f10;overflow:hidden'
  document.body.append(canvas)
  const engine = await Engine.create({ canvas, start: [fx, fz], first: (query.get('sky') as BiomeId) ?? 'serra', webgl: query.get('gl') === 'webgl', tier: (query.get('tier') as Tier) ?? 'high' })
  const { ctx, ground, layout, maps, climate } = engine
  const { camera, renderer, car } = ctx
  const base = ground.height(fx, fz)
  const [ex, ey, ez] = numbers('eye', [fx + 4, 1.8, fz + 30])
  const [ax, ay, az] = numbers('at', [fx, 3, fz])
  camera.fov = Number(query.get('fov') ?? 50)
  camera.position.set(ex, ground.height(ex, ez) + ey, ez)
  camera.lookAt(ax, base + ay, az)
  camera.updateProjectionMatrix()
  await Promise.all((['lucas', 'natal', 'praia', 'serra'] as BiomeId[]).map((id) => (climate.weights[id] > 0 ? engine.sky.load(id) : null)))
  engine.focus.set(fx, base, fz)
  car.position.copy(engine.focus).setY(500)
  const weights = { lucas: 0, natal: 0, praia: 0, serra: 0, mistico: 0 }
  const frost = (x: number, z: number) => {
    climate.sample(x, z, weights)
    return Math.max(weights.natal, ground.surface(x, z) === 'snow' ? 0.8 : 0)
  }
  const read = (layer: number, channel: 'r' | 'g' | 'b') => (xz: any) => maps.paint(xz, layer).level(0)[channel]
  const vegetation = await Vegetation.create(ctx, await loadPlacements(ctx), { snow: frost })
  const grass = await Grass.create(ctx, {
    heightTexture: maps.height,
    worldSize: layout.size,
    nodes: { height: maps.heightAt, normal: (xz) => maps.normalAt(xz), density: read(PAINT.c, 'b'), snow: read(PAINT.light, 'b'), beach: read(PAINT.b, 'g'), dry: () => 0.25 },
    occupied: (x, z) => ['grass', 'sand', 'dirt', 'snow'].includes(ground.surface(x, z))
  })
  const off = (query.get('off') ?? '').split(',')
  ctx.scene.add(vegetation.group, grass.group)
  vegetation.group.visible = !off.includes('plants')
  grass.group.visible = !off.includes('grass')
  const heading = new THREE.Vector3(ax - ex, 0, az - ez).normalize()
  const speed = Number(query.get('speed') ?? 0)
  const step = (dt: number) => {
    if (speed) {
      camera.position.addScaledVector(heading, speed * dt)
      camera.position.y = ground.height(camera.position.x, camera.position.z) + ey
      engine.focus.addScaledVector(heading, speed * dt)
    }
    const from = performance.now()
    vegetation.update({ dt, time: 0 })
    grass.update({ dt, time: 0 })
    const own = performance.now() - from
    engine.step(dt)
    return own
  }
  let draws = { calls: 0, triangles: 0 }
  const bench = async (count = 60) => {
    renderer.setAnimationLoop(null)
    const { device } = renderer.backend as any
    let own = 0
    let peak = 0
    const start = performance.now()
    for (let i = 0; i < count; i++) {
      const cost = step(1 / 60)
      own += cost
      peak = Math.max(peak, cost)
      if (device) await device.queue.onSubmittedWorkDone()
      else await new Promise((done) => requestAnimationFrame(done))
    }
    return { frame: Number(((performance.now() - start) / count).toFixed(2)), own: Number((own / count).toFixed(3)), peak: Number(peak.toFixed(2)), ...draws, counts: vegetation.counts(), grass: grass.counts() }
  }
  const timer = new THREE.Timer()
  let frames = 0
  renderer.setAnimationLoop(() => {
    timer.update()
    step(Math.min(timer.getDelta(), 0.05))
    draws = { calls: renderer.info.render.drawCalls, triangles: renderer.info.render.triangles }
    if (++frames === 40) window.__ready = true
  })
  Object.assign(window, { __engine: engine, __vegetation: vegetation, __grass: grass, __bench: bench, __stats: () => ({ fps: Math.round(1 / engine.average), ...draws, counts: vegetation.counts(), grass: grass.counts() }) })
}
