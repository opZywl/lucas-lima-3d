import { BoxGeometry, Group, Mesh, MeshStandardNodeMaterial } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { CAST, pack } from '../src/people/cast.ts'
import { Crowd } from '../src/people/crowd.ts'
import { People, type PeoplePlan, type PoseId } from '../src/people/index.ts'
import { FLOATS, WEAR, type Wear } from '../src/people/look.ts'
import { Motion } from '../src/people/motion.ts'
import type { BiomeId } from '../src/types.ts'
import { createStage } from './stage.ts'

const query = new URLSearchParams(location.search)
const mode = query.get('mode') ?? 'plaza'
const number = (name: string, fallback: number) => Number(query.get(name) ?? fallback)
const stage = await createStage({ eye: [0, 1.6, 6], at: [0, 1, 0], fov: number('fov', 45) })

if (query.get('raw') === '1') {
  const loader = new GLTFLoader()
  const packed = stage.assets.gltf.bind(stage.assets)
  stage.assets.gltf = (path: string) => (path.startsWith('people/') ? loader.loadAsync(`/blender/out/${path}`) : packed(path)) as any
}

if (mode === 'gallery') {
  const motion = await Motion.create(stage.assets)
  const root = new Group()
  stage.scene.add(root)
  const region = query.get('looks') as BiomeId | null
  const outfits = CAST.flatMap((role) => (region ? (role.looks[region] ?? []) : []).map((outfit) => ({ id: role.id, outfit })))
  const who = region ? outfits.map((entry) => entry.id) : (query.get('who')?.split(',') ?? CAST.map((role) => role.id))
  const clips = (query.get('clip') ?? 'idle').split(',')
  const wear = (query.get('wear') ?? '').split(',').filter(Boolean).reduce((sum, kind) => sum | (1 << WEAR[kind as Wear]), 0)
  const yaw = (number('yaw', 180) * Math.PI) / 180
  const gap = number('gap', 0.95)
  const columns = number('columns', Math.max(who.length, clips.length))
  const level = number('level', 0)
  const frozen = query.has('freeze')
  const made = new Map<string, Promise<Crowd>>()
  const states = await Promise.all(
    who.map(async (id) => {
      const rig = motion.rig(CAST.find((role) => role.id === id)!.rig)
      if (!made.has(id)) made.set(id, Crowd.create(stage.assets, id, rig, motion.bones, 32, root, [true, true, true]))
      return { rig, crowd: await made.get(id)! }
    })
  )
  const total = Math.max(who.length, clips.length)
  const state = new Float32Array(FLOATS)
  const tint = (name: string) => {
    const hex = query.get(name)
    const c = hex ? [0, 2, 4].map((i) => Math.round((parseInt(hex.slice(i, i + 2), 16) / 255) * 255)) : [127, 127, 127]
    return c[0] + c[1] * 256 + c[2] * 65536
  }
  const tints = ['top', 'bottom', 'accent'].map(tint)
  let time = 0
  stage.onFrame((frame) => {
    time += frame.dt
    for (const { crowd } of states) crowd.begin()
    for (let i = 0; i < total; i++) {
      const { rig, crowd } = states[i % states.length]
      const clip = rig.clips.get(clips[i % clips.length])!
      const at = frozen ? number('freeze', 0) * clip.seconds : time
      const f = (at * clip.fps) % clip.frames
      const a = Math.floor(f)
      state.fill(0)
      state[0] = ((i % columns) - (Math.min(total, columns) - 1) / 2) * gap
      state[1] = number('lift', 0)
      state[2] = -Math.floor(i / columns) * number('rows', 1.6)
      state[3] = yaw
      state[4] = clip.row + a
      state[5] = clip.row + ((a + 1) % clip.frames)
      state[6] = f - a
      state[12] = number('gaze', 0)
      state[13] = number('nod', 0)
      state[14] = 1
      state[16] = tints[0]
      state[17] = tints[1]
      state[18] = tints[2]
      const prop = WEAR[clip.name as Wear]
      state[19] = wear | (prop ? 1 << prop : 0)
      if (region) {
        const { outfit } = outfits[i % outfits.length]
        state[16] = pack(outfit.top)
        state[17] = pack(outfit.bottom)
        state[18] = pack(outfit.accent)
        for (const kind of outfit.wear ?? []) state[19] |= 1 << WEAR[kind]
      }
      state.copyWithin(20, 0, 16)
      crowd.push(level, state)
    }
    for (const { crowd } of states) crowd.end()
  })
} else {
  const biome = (query.get('biome') ?? 'lucas') as BiomeId
  const walkers = number('walkers', 60)
  stage.quality.people = number('people', 80)
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => {
    const mesh = new Mesh(new BoxGeometry(w, h, d), new MeshStandardNodeMaterial({ color, roughness: 0.7 }))
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = true
    stage.scene.add(mesh)
    return mesh
  }
  const poses: PoseId[] = ['idle', 'talk', 'listen', 'phone', 'call', 'photo', 'wave', 'cheer', 'clap', 'sit', 'sit', 'sitGround', 'lie', 'dance', 'skate']
  const spots: PeoplePlan['spots'] = poses.map((pose, i) => {
    const x = (i % 8) * 1.7 - 5.95
    const z = Math.floor(i / 8) * -2.6 + 1.2
    if (pose === 'sit') box(x, 0.225, z + 0.08, 0.5, 0.45, 0.46, 0x6b5240)
    return { at: [x, 0, z], yaw: pose === 'talk' ? Math.PI * 1.5 : pose === 'listen' ? Math.PI / 2 : Math.PI, pose, biome, seat: pose === 'sit' ? 0.45 : undefined, radius: 1.6 }
  })
  const ring = (w: number, d: number): [number, number][] => [[-w, -d], [w, -d], [w, d], [-w, d]]
  const plan: PeoplePlan = {
    walks: walkers
      ? [
          { path: ring(13, 7.5), loop: true, count: Math.round(walkers * 0.5), biome },
          { path: ring(17, 11), loop: true, count: Math.round(walkers * 0.35), biome },
          { path: [[-22, 9], [0, 14], [22, 9]], loop: false, count: Math.round(walkers * 0.15), biome }
        ]
      : [],
    spots: query.get('spots') === '0' ? [] : spots
  }
  const started = performance.now()
  const people = await People.create(stage, plan)
  const loaded = performance.now() - started
  const { car } = stage
  const mode = query.get('car')
  const speed = number('v', 9)
  const body = mode ? [box(0, 0.62, 500, 1.84, 0.62, 4.3, 0x9c2323), box(0, 1.12, 500, 1.5, 0.5, 2.1, 0x222429)] : []
  let time = number('phase', 0)
  let honk = number('horn', 0)
  let worst = 9
  const cost = { sum: 0, count: 0, peak: 0 }
  const advance = (frame: { dt: number; time: number }) => {
    time += frame.dt
    if (mode) {
      const old = car.position.clone()
      if (mode === 'park') car.position.set(number('cx', 0), 0, number('cz', 5.2))
      else {
        const span = number('span', 60)
        const lap = (time * speed) % (span * 2)
        const x = lap < span ? lap - span / 2 : span * 1.5 - lap
        car.position.set(x, 0, number('cz', 7.5) + Math.sin(x * 0.16) * number('weave', 0.8))
      }
      car.velocity.copy(car.position).sub(old).divideScalar(frame.dt || 1)
      if (car.velocity.length() > speed * 2) car.velocity.set(0, 0, 0)
      car.speed = car.velocity.length()
      if (car.speed > 0.1) car.forward.copy(car.velocity).normalize()
      else if (mode === 'park') car.forward.set(1, 0, 0)
      for (const part of body) {
        part.position.x = car.position.x
        part.position.z = car.position.z
        part.rotation.y = Math.atan2(-car.forward.x, -car.forward.z)
      }
    }
    if (honk > 0 && (honk -= frame.dt) <= 0) {
      honk = number('horn', 0)
      stage.events.emit('horn')
    }
    const before = performance.now()
    people.update(frame)
    const spent = performance.now() - before
    if (++cost.count > 60) {
      cost.sum += spent
      cost.peak = Math.max(cost.peak, spent)
    }
    for (const p of people.bodies()) {
      const dx = p.x - car.position.x
      const dz = p.z - car.position.z
      const lx = Math.abs(dx * -car.forward.z + dz * car.forward.x)
      const lz = Math.abs(dx * car.forward.x + dz * car.forward.z)
      worst = Math.min(worst, Math.max(lx - 0.92, lz - 2.15))
    }
  }
  if (!query.has('film')) stage.onFrame(advance)
  const film = async () => {
    const tiles = number('film', 9)
    const columns = number('columns', 3)
    const every = number('every', 0.2)
    const from = number('from', 2)
    const { renderer, scene, camera } = stage
    renderer.setAnimationLoop(null)
    const sheet = document.createElement('canvas')
    const w = Math.floor(innerWidth / columns)
    const h = Math.floor(innerHeight / Math.ceil(tiles / columns))
    sheet.width = innerWidth
    sheet.height = innerHeight
    sheet.style.cssText = 'position:fixed;inset:0;z-index:9'
    document.body.append(sheet)
    renderer.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    const chase = query.has('chase')
    const pen = sheet.getContext('2d')!
    let shown = 0
    for (let i = 0; shown < tiles; i++) {
      const clock = i / 60
      advance({ dt: 1 / 60, time: clock })
      if (chase) {
        const back = number('chase', 9)
        camera.position.set(car.position.x - car.forward.x * back, 3.2, car.position.z - car.forward.z * back)
        camera.lookAt(car.position.x + car.forward.x * 6, 0.8, car.position.z + car.forward.z * 6)
      }
      camera.updateMatrixWorld()
      const take = clock >= from + shown * every
      if (!take && clock < from - 0.1 && i > 90) continue
      renderer.render(scene, camera)
      if (i < 90) await new Promise((r) => setTimeout(r, 16))
      if (!take) continue
      pen.drawImage(renderer.domElement, (shown % columns) * w, Math.floor(shown / columns) * h, w - 3, h - 3)
      shown++
      await new Promise((r) => setTimeout(r, 0))
    }
  }
  const bench = async (frames = 80) => {
    const { renderer, scene, camera } = stage
    renderer.setAnimationLoop(null)
    await new Promise((r) => setTimeout(r, 1500))
    const backend: any = renderer.backend
    const flush = async () => {
      if (backend.isWebGPUBackend) return backend.device.queue.onSubmittedWorkDone()
      const pixel = new Uint8Array(4)
      backend.gl.readPixels(0, 0, 1, 1, backend.gl.RGBA, backend.gl.UNSIGNED_BYTE, pixel)
    }
    const group = scene.getObjectByName('people')!
    const run = async (shown: boolean) => {
      group.visible = shown
      for (let i = 0; i < 6; i++) renderer.render(scene, camera)
      await flush()
      const start = performance.now()
      let brain = 0
      for (let i = 0; i < frames; i++) {
        const before = performance.now()
        if (shown) people.update({ dt: 1 / 60, time: i / 60 })
        brain += performance.now() - before
        renderer.render(scene, camera)
      }
      const cpu = (performance.now() - start) / frames
      await flush()
      return { frame: Number(((performance.now() - start) / frames).toFixed(2)), cpu: Number(cpu.toFixed(2)), update: Number((brain / frames).toFixed(3)), calls: renderer.info.render.drawCalls, triangles: renderer.info.render.triangles }
    }
    const out = { without: await run(false), with: await run(true), again: await run(false), more: await run(true) }
    return JSON.stringify(out)
  }
  Object.assign(window, { __bench: bench, __people: people, __report: () => ({ people: people.bodies().length, loaded: Math.round(loaded), average: Number((cost.sum / Math.max(1, cost.count - 60)).toFixed(3)), peak: Number(cost.peak.toFixed(2)), gap: Number(worst.toFixed(2)), ...stage.stats() }) })
  await stage.start()
  if (query.has('film')) await film()
  Object.assign(window, { __shown: true })
}
if (mode === 'gallery') await stage.start()
