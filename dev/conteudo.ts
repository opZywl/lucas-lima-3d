import type { BiomeId, Lang, Tier } from '../src/types.ts'

const query = new URLSearchParams(location.search)
const lang = (query.get('lang') as Lang) ?? 'en'

async function sheet() {
  const [{ Studio }, { panelOf, styleOf }, { wordingOf }, { loadSnapshot, dataUrl }, layout] = await Promise.all([
    import('../src/content/screens/studio.ts'),
    import('../src/content/screens/panels.ts'),
    import('../src/content/screens/wording.ts'),
    import('../src/portfolio/data.ts'),
    import('../shared/layout.json')
  ])
  const portfolio = await loadSnapshot()
  const words = wordingOf(layout.default as any)
  const absolute = (path: string) => new URL(dataUrl(path), document.baseURI).href
  const near: [number, number] = [1024, 640]
  const far: [number, number] = [256, 160]
  const roads = Object.values((layout.default as any).roads as Record<string, any>).map((road) => ({ width: road.width, dirt: road.surface !== 'asphalt', points: road.points.flatMap((p: number[]) => [p[0], p[2]]) }))
  const studio = await Studio.create({ font: absolute('fonts/space-grotesk.woff2'), near, far, map: { image: absolute('terrain/map.webp'), size: (layout.default as any).size, roads } }, !query.has('local'))
  const page = document.createElement('div')
  page.id = 'sheet'
  document.body.append(page)
  const area = Number(query.get('area') ?? 150000)
  const list: [Record<string, unknown>, number, number][] = JSON.parse(query.get('sheet') || '[]')
  let id = 0
  for (const [data, w, h] of list) {
    const screen = { name: 'x', at: [0, 14, 60], yaw: 0, pitch: 0, width: w, height: h, ...data } as any
    const panel = panelOf(screen, portfolio, lang, words)
    const style = styleOf(screen, panel.kind)
    const picture = panel.picture && !query.has('plain') ? absolute(panel.picture) : ''
    const start = performance.now()
    const done = await studio.paint({ id: ++id, panel, style, aspect: w / h, seed: id * 0.37, near: true, far: true, picture })
    console.info(panel.kind, style, Math.round(performance.now() - start), 'ms')
    if (!done) continue
    const small = query.has('far')
    const [cw, ch] = small ? far : near
    const raw = new OffscreenCanvas(cw, ch)
    raw.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray((small ? done.far : done.near)!), cw, ch), 0, 0)
    const canvas = document.createElement('canvas')
    canvas.className = style
    canvas.width = Math.round(Math.sqrt((area * w) / h))
    canvas.height = Math.round(Math.sqrt((area * h) / w))
    const pen = canvas.getContext('2d')!
    pen.imageSmoothingQuality = 'high'
    if (w / h < 0.8) pen.setTransform(0, canvas.height / cw, canvas.width / ch, 0, 0, 0)
    else pen.setTransform(canvas.width / cw, 0, 0, canvas.height / ch, 0, 0)
    pen.drawImage(raw, 0, 0)
    page.append(canvas)
  }
  Object.assign(window, { __ready: true, __threaded: studio.threaded })
}

async function world() {
  const [THREE, { Engine }, { Physics }, { Vehicle }, { CarVisual }, { CameraRig }, { riverCurrent }, { uTime }, { Content }, { loadSnapshot }] = await Promise.all([
    import('three/webgpu'),
    import('../src/core/engine.ts'),
    import('../src/physics/world.ts'),
    import('../src/physics/vehicle.ts'),
    import('../src/car/visual.ts'),
    import('../src/camera/rig.ts'),
    import('../src/water/flow.ts'),
    import('../src/core/uniforms.ts'),
    import('../src/content/content.ts'),
    import('../src/portfolio/data.ts')
  ])
  const ids = (query.get('id') ?? 'amostra').split(',').filter(Boolean)
  const [sx, sz, turn] = (query.get('at') ?? '0,26,0').split(',').map(Number)
  const canvas = document.createElement('canvas')
  document.body.append(canvas)
  const first = (query.get('sky') as BiomeId) ?? 'lucas'
  const engine = await Engine.create({ canvas, start: [sx, sz], first, webgl: query.get('gl') === 'webgl', tier: (query.get('tier') as Tier) ?? 'high' })
  const { ctx, ground, layout, climate } = engine
  const physics = await Physics.create({ ground, events: ctx.events })
  physics.setTerrain({ heights: ground.heights, columns: ground.samples, rows: ground.samples, sizeX: ground.size, sizeZ: ground.size })
  const portfolio = await loadSnapshot()
  const content = await Content.create({ ctx, engine, physics, portfolio, lang, threaded: !query.has('local') })
  physics.setWaves((x, z) => content.sea(x, z, uTime.value) - ground.water(x, z), riverCurrent(layout))
  const spent: Record<string, number[]> = {}
  let longest = 0
  const shelf = async () => {
    const table = (await import('../shared/props.json')).default as unknown as Record<string, { size: number[]; pack: string }>
    const asked = query.get('props')!.split(',')
    const names = Object.keys(table).filter((name) => asked.includes('all') || asked.includes(name) || asked.includes(table[name].pack))
    const [px, pz, wide] = (query.get('shelf') ?? '-18,-4,36').split(',').map(Number)
    const rows: Record<string, unknown>[] = []
    let x = 0
    let z = 0
    let deep = 0
    for (const name of names) {
      const [w, , d] = table[name].size
      if (w > 8) continue
      if (x + w > wide) {
        x = 0
        z += deep + 0.9
        deep = 0
      }
      const cx = px + x + w / 2
      const cz = pz + z + d / 2
      rows.push({ name, at: [cx, ground.height(cx, cz) + 0.02, cz], yaw: 0, scale: 1 })
      x += w + 0.7
      deep = Math.max(deep, d)
    }
    return rows
  }
  if (query.has('plants')) {
    const [{ Vegetation }, { loadPlacements }] = await Promise.all([import('../src/vegetation/vegetation.ts'), import('../src/vegetation/placements.ts')])
    const plants = await Vegetation.create(ctx, await loadPlacements(ctx), { snow: (x: number, z: number) => ground.snow(x, z) } as any)
    ctx.scene.add(plants.group)
    engine.onFrame((frame) => plants.update(frame))
  }
  const fill = async () => {
    for (const id of ids) {
      const start = performance.now()
      longest = 0
      const biome = await engine.addBiome(id)
      const middle = performance.now()
      const rough = longest
      longest = 0
      if (query.has('props') && id === ids[0]) biome.data.props.push(...((await shelf()) as any[]))
      physics.addStatics(biome.data.colliders)
      await content.add(biome)
      spent[id] = [middle - start, rough, performance.now() - middle, longest].map(Math.round)
    }
  }
  const vehicle = new Vehicle(physics, ctx.car)
  const car = await CarVisual.create(ctx)
  ctx.scene.add(car.group)
  const rig = new CameraRig(ctx.camera, ground)
  rig.obstacle = (from, to) => physics.clearance(from, to, 'camera')
  vehicle.respawn({ x: sx, z: sz, yaw: ((turn || 0) * Math.PI) / 180 })
  physics.update(1 / 60)
  rig.snap(ctx.car)
  const held = new Set<string>()
  addEventListener('keydown', (event) => held.add(event.code))
  addEventListener('keyup', (event) => held.delete(event.code))
  addEventListener('resize', () => engine.resize())
  const target = new THREE.Vector3()
  let free = false
  let busy = 0
  let still = false
  const on = (code: string) => (held.has(code) ? 1 : 0)
  engine.onFrame((frame) => {
    vehicle.setInput({ throttle: on('KeyW'), brake: on('KeyS'), steer: on('KeyA') - on('KeyD'), handbrake: on('Space'), boost: held.has('ShiftLeft') })
    const { position } = ctx.car
    if (!still) {
      physics.focus.x = position.x
      physics.focus.y = position.y
      physics.focus.z = position.z
      physics.update(frame.dt)
    }
    car.update(frame)
    if (free) ctx.camera.lookAt(target)
    else {
      rig.update(frame, ctx.car)
      engine.focus.copy(position)
    }
    const start = performance.now()
    content.update(frame)
    busy += (performance.now() - start - busy) * 0.05
  })
  await Promise.all((['lucas', 'natal', 'praia', 'serra'] as BiomeId[]).map((id) => (climate.weights[id] > 0 ? engine.sky.load(id) : null)))
  await engine.warm(ctx.scene)
  const timer = new THREE.Timer()
  let frames = 0
  let before = 0
  let watching: ((ms: number) => void) | null = null
  let watch: any = null
  ctx.renderer.setAnimationLoop(() => {
    const now = performance.now()
    if (before) longest = Math.max(longest, now - before)
    before = now
    timer.update()
    const dt = Math.min(timer.getDelta(), 0.05)
    if (watching) {
      watch ??= new (THREE as any).GPUTimer(ctx.renderer)
      watch.begin()
      engine.step(dt)
      void watch.end().then((result: any) => result && watching?.(result.delta))
    } else engine.step(dt)
    if (++frames === 24) (window as any).__ready = true
  })
  const loaded = fill()
  loaded.catch((error) => console.error('fill', error))
  const until = (count: number) =>
    new Promise<void>((done) => {
      const goal = frames + count
      const wait = () => (frames > goal ? done() : setTimeout(wait, 16))
      wait()
    })
  const look = async (from: number[], to: number[], near?: number[] | null, fov = 45, ms = 900) => {
    const place = near ?? [to[0], to[2]]
    await loaded
    free = true
    engine.focus.set(place[0], ground.height(place[0], place[1]), place[1])
    climate.settle(place[0], place[1])
    await Promise.all((['lucas', 'natal', 'praia', 'serra'] as BiomeId[]).map((id) => (climate.weights[id] > 0 ? engine.sky.load(id) : null)))
    ctx.camera.position.set(from[0], from[1], from[2])
    target.set(to[0], to[1], to[2])
    ctx.camera.fov = fov
    ctx.camera.updateProjectionMatrix()
    const start = performance.now()
    await until(10)
    while (performance.now() - start < 12000 && !(content.screens.settled && performance.now() - start > ms)) await new Promise((done) => setTimeout(done, 30))
    await until(12)
  }
  const cost = async (samples = 40) => {
    const list: number[] = []
    watching = (ms) => list.push(ms)
    while (list.length < samples) await new Promise((done) => setTimeout(done, 20))
    watching = null
    list.sort((x, y) => x - y)
    return +list[samples >> 1].toFixed(2)
  }
  const mine = () => ctx.scene.children.filter((child) => /^(texts\/|screens |movers |loose |props )/.test(child.name))
  const drawn = async () => {
    const { info } = ctx.renderer
    await until(3)
    return { calls: info.render.drawCalls, triangles: info.render.triangles }
  }
  const share = async () => {
    const groups = mine()
    const full = await drawn()
    const gpu = await cost()
    for (const child of groups) child.layers.disableAll()
    const layers: [any, number][] = []
    for (const group of groups) group.traverse((child: any) => (layers.push([child, child.layers.mask]), child.layers.disableAll()))
    const bare = await drawn()
    const less = await cost()
    for (const [child, mask] of layers) child.layers.mask = mask
    for (const child of groups) child.layers.enable(0)
    await until(3)
    return { calls: full.calls - bare.calls, triangles: full.triangles - bare.triangles, total: full, gpu: +(gpu - less).toFixed(2), whole: gpu }
  }
  const crowd = async (total: number) => {
    const { protos } = engine.biomes.get(ids[0])!
    const movers: any[] = []
    const kinds = ['swing', 'bob', 'spin', 'drift', 'path']
    for (let i = 0; i < total; i++) {
      const kind = kinds[i % kinds.length]
      const at = [-330 + ((i * 7.3) % 44), 25 + (i % 5) * 0.8, -26 + ((i * 3.7) % 52)]
      if (kind === 'path') movers.push({ name: `c${i}`, kind, protos: ['vagonete'], speed: 2 + (i % 3), closed: true, points: [at, [at[0] + 8, at[1], at[2]], [at[0] + 8, at[1] + 1, at[2] + 8], [at[0], at[1], at[2] + 8]] })
      else if (kind === 'bob') movers.push({ name: `c${i}`, kind, protos: ['barco'], at: [-6 + ((i * 5.1) % 56), 0, 384 + ((i * 3.3) % 30)], yaw: i })
      else movers.push({ name: `c${i}`, kind, protos: [kind === 'swing' ? 'lanterna' : kind === 'spin' ? 'velas' : 'balao'], at, yaw: i, axis: kind === 'spin' ? 'z' : 'x', scale: 0.5 })
    }
    await content.movers.add({ id: 'crowd', protos, data: { movers, instances: {}, protos: {} } } as any)
  }
  Object.assign(window, {
    __world: { engine, physics, vehicle, rig },
    __crowd: crowd,
    __content: content,
    __loaded: loaded.then(() => 1),
    __portfolio: portfolio,
    __look: look,
    __cost: cost,
    __share: share,
    __drive: (x: number, z: number, yaw = 0) => {
      free = false
      vehicle.respawn({ x, z, yaw: (yaw * Math.PI) / 180 })
      climate.settle(x, z)
      physics.update(1 / 60)
      rig.snap(ctx.car)
    },
    __free: (value: boolean) => (free = value),
    __still: (value: boolean) => (still = value),
    __language: (next: Lang) => ctx.events.emit('language', { lang: next }),
    __stats: () => ({
      backend: ctx.quality.webgpu ? 'webgpu' : 'webgl',
      fps: Math.round(1 / engine.average),
      calls: ctx.renderer.info.render.drawCalls,
      triangles: ctx.renderer.info.render.triangles,
      content: +busy.toFixed(3),
      movers: [content.movers.count, content.movers.moving, content.movers.solid, +content.movers.cost.toFixed(3)],
      loose: content.loose.count,
      boards: [content.screens.count, content.screens.sharp, content.screens.uploads, +(content.screens.bytes / 1e6).toFixed(1)],
      props: [content.props.known, content.props.missing],
      glyphs: +content.texts.fill.toFixed(2),
      added: spent,
      times: content.times,
      memory: ctx.renderer.info.memory
    })
  })
}

if (query.has('sheet')) await sheet()
else await world()
