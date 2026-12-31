import * as THREE from 'three/webgpu'
import { Fn, abs, atan, attribute, float, floor, fract, hash, ivec2, length, max, min, mix, positionWorld, sRGBTransferOETF, screenUV, sin, smoothstep, step, texture, textureSize, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { boot } from '../src/boot'
import { Batch } from '../src/biomes/batch'
import { release } from '../src/core/held'
import { uNight, uWet } from '../src/core/uniforms'
import { MIDDLE, TURN } from '../src/lair/plan'
import { MOODS, tone, type Mood } from '../src/sky/moods'
import { Projection, TOP, VIEW, type Sheet } from '../src/ui/map/projection'
import { Balloon } from '../src/shores/balloon'
import { WorldMaps } from '../src/terrain/maps'
import { Regions } from '../src/world/regions'
import type { World } from '../src/world/world'
import { SPECIES } from '../src/vegetation/species'
import lanes from './margens.lanes.json'
import { waysOf } from './mapa.ways'

const THRIFT = 60
const LENS = 0.35
const DEEP = 1600
const BACK = 140
const HIGHER = 64
const TALLER = 512
const HIDDEN = ['weather', 'progress', 'people', 'life', 'happenings', 'grass', 'game']
const STANDING = ['barge', 'camp', 'watch', 'cage']
const HARBOURS = [[-545, -189], [-97, -272]]
const HARBOUR = 46
const EAST = 690
const SOUTH = 664
const FLOOR = 0.3
const CRUMB = 130
const BUOYS = 600
const PIER = [[71.3, 274], [71.3, 392]]
const GAP = 15
const TICK = { dt: 1 / 30, time: 0 }
const MOORED = 420
const CALM = 20
const COARSE = 4
const SHADE = 0.42
const SWELL = 0.3
const BAY = [40, 440]
const PORTRAIT = { turn: 0, lean: -0.56, sink: 16 }
const NOON = { lucas: 0, natal: 0, praia: 1, serra: 0 }

Object.defineProperty(Batch, 'thrift', { get: () => THRIFT, set: () => {} })
Object.defineProperty(Batch, 'haze', { get: () => Infinity, set: () => {} })
Balloon.prototype.pop = () => {}

const maker = WorldMaps as any
const make = maker.create.bind(maker)
maker.create = async (...args: unknown[]) => {
  const maps = await make(...args)
  const { sunlight: lit, ambient: open } = maps
  const afloat = () => step(positionWorld.y, 0.02)
  maps.sunlight = (Fn as any)(() => {
    const away = abs(positionWorld.xz)
    return mix(lit(), float(1), max(afloat(), smoothstep(478, 506, max(away.x, away.y))))
  })
  maps.ambient = (Fn as any)(() => mix(open(), float(1), afloat()))
  return maps
}

const atlas = Regions as any
const gather = atlas.create.bind(atlas)
atlas.create = async (...args: unknown[]) => {
  const regions: Regions = await gather(...args)
  for (const data of regions.data.values()) data.movers = data.movers.filter(({ kind, solid }) => kind !== 'path' || !solid)
  return regions
}

const MOOD: Mood = {
  ...MOODS.praia,
  sun: tone('#fff4dc', 2.95),
  shadeLow: tone('#6a74dc', 0.62),
  shadeHigh: tone('#a4bcff', 0.74),
  crease: tone('#6a5ad8'),
  rim: tone('#fff6d8', 0),
  vivid: 1.12,
  lift: 0.84,
  lamp: 0,
  veil: 0.12,
  moon: 0,
  stars: 0,
  aurora: 0,
  gloss: 0.4,
  exposure: 1,
  haze: 0,
  glow: 0,
  saturation: 1,
  contrast: 1,
  tint: [1, 1, 1],
  vignette: 0,
  bloom: 0,
  glare: 0,
  shafts: 0
}

const SEA = { foam: '#ffffff', shore: '#a2f0e2', shallow: '#5fdcdc', middle: '#3cb6dc', deep: '#3a94cf', abyss: '#357fc0' }

export interface Plate {
  sheet: 'top' | 'view'
  u: number
  v: number
  wide: number
  high: number
  columns: number
  rows: number
}

export interface Cut {
  x: number
  z: number
  reach: number
  tall: number
  lift?: number
}

const beyond = (x: number, z: number) => Math.abs(x) > EAST || Math.abs(z) > SOUTH

const paint = (hex: string) => vec3(...(new THREE.Color(hex).toArray() as [number, number, number]))

const stream = () => {
  const material = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 })
  const side = abs((attribute as any)('side', 'float'))
  material.colorNode = mix(mix(paint(SEA.middle), paint(SEA.shallow), smoothstep(0.3, 0.42, side)), paint(SEA.shore), smoothstep(0.62, 0.72, side))
  return material
}

const pond = (maps: World['engine']['maps']) => {
  const material = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 })
  material.colorNode = (Fn as any)(() => {
    const sunk = positionWorld.y.sub((maps as any).heightAt(positionWorld.xz)).toVar()
    const colour = mix(paint(SEA.foam), paint(SEA.shore), smoothstep(0.12, 0.2, sunk)).toVar()
    colour.assign(mix(colour, paint(SEA.shallow), smoothstep(0.75, 0.9, sunk)))
    colour.assign(mix(colour, paint(SEA.middle), smoothstep(1.7, 1.95, sunk)))
    return colour
  })()
  return material
}

const ROADS = { asphalt: { body: '#7663bd', edge: '#f3ecff' }, dirt: { body: '#dd9a5c', edge: '#ffe6ba' }, stone: { body: '#c08fe6', edge: '#ffe9b8' } }
const WIDER = 1.18
const LIFT = 0.45

const GHOST = { step: 9, share: 0.62, body: '#9a86e6', edge: '#ffffff' }

const pave = ({ roads, bridges, tunnels }: World['engine']['layout']) => {
  const group = new THREE.Group()
  const near = (points: readonly (readonly number[])[], x: number, z: number) => points.some((c) => Math.hypot(c[0] - x, c[2] - z) < 1.2)
  const spans = bridges.flatMap(({ points }) => points)
  const holes = tunnels.flatMap(({ points }) => points)
  for (const { width, surface, points } of Object.values(roads)) {
    const place: number[] = []
    const band: number[] = []
    const index: number[] = []
    const buried: number[] = []
    let along = 0
    points.forEach(([x, y, z], i) => {
      const a = points[Math.max(0, i - 1)]
      const b = points[Math.min(points.length - 1, i + 1)]
      const run = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1
      if (i) along += Math.hypot(x - points[i - 1][0], z - points[i - 1][2])
      const half = (width / 2) * WIDER
      for (const side of [-1, 1]) {
        place.push(x - ((b[2] - a[2]) / run) * half * side, y + LIFT, z + ((b[0] - a[0]) / run) * half * side)
        band.push(side, along, half)
      }
      if (!i || near(spans, x, z)) return
      const at = i * 2
      const list = near(holes, x, z) ? buried : index
      list.push(at - 2, at - 1, at, at - 1, at + 1, at)
    })
    const strip = (list: number[]) => {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(place, 3))
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(place.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
      geometry.setAttribute('band', new THREE.Float32BufferAttribute(band, 3))
      geometry.setIndex(list)
      return geometry
    }
    const lane = (attribute as any)('band', 'vec3')
    const from = abs(lane.x).oneMinus().mul(lane.z)
    const add = (list: number[], material: THREE.Material, shaded: boolean) => {
      const mesh = new THREE.Mesh(strip(list), material)
      mesh.receiveShadow = shaded
      mesh.frustumCulled = false
      mesh.renderOrder = shaded ? 0 : 60
      group.add(mesh)
    }
    const { body, edge } = ROADS[surface]
    const material = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide })
    const dash = step(abs(lane.x).mul(lane.z), 0.28).mul(step(fract(lane.y.div(9)), 0.5)).mul(surface === 'asphalt' ? 1 : 0)
    material.colorNode = mix(paint(body), paint(edge), max(smoothstep(0.75, 0.6, from), dash))
    add(index, material, true)
    if (!buried.length) continue
    const ghost = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })
    const beat = abs(fract(lane.y.div(GHOST.step)).sub(0.5)).mul(GHOST.step)
    const rim = min(from, float((GHOST.step * GHOST.share) / 2).sub(beat))
    ghost.colorNode = mix(paint(GHOST.body), paint(GHOST.edge), smoothstep(1.05, 0.9, rim))
    ghost.opacityNode = smoothstep(0, 0.12, rim)
    add(buried, ghost, false)
  }
  return group
}

const canvas = document.querySelector('canvas')!
void boot({ canvas, query: new URLSearchParams(location.search), sketch: null })

const until = async (ready: () => boolean) => {
  while (!ready()) await new Promise((done) => setTimeout(done, 60))
}

const encode = (bytes: Uint8Array) => {
  let text = ''
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(text)
}

const spread = (land: Uint8Array, size: number) => {
  const far = 1e9
  const line = new Float64Array(size)
  const out = new Float64Array(size * size)
  const spots = new Int32Array(size)
  const edges = new Float64Array(size + 1)
  for (let i = 0; i < out.length; i++) out[i] = land[i] ? 0 : far
  const run = (start: number, stride: number) => {
    for (let i = 0; i < size; i++) line[i] = out[start + i * stride]
    let k = 0
    spots[0] = 0
    edges[0] = -Infinity
    edges[1] = Infinity
    for (let q = 1; q < size; q++) {
      let s = 0
      do {
        const p = spots[k]
        s = (line[q] + q * q - line[p] - p * p) / (2 * q - 2 * p)
      } while (s <= edges[k] && --k >= 0)
      spots[++k] = q
      edges[k] = s
      edges[k + 1] = Infinity
    }
    k = 0
    for (let q = 0; q < size; q++) {
      while (edges[k + 1] < q) k++
      out[start + q * stride] = (q - spots[k]) ** 2 + line[spots[k]]
    }
  }
  for (let x = 0; x < size; x++) run(x, size)
  for (let z = 0; z < size; z++) run(z * size, 1)
  return out
}

const region = (land: Uint8Array, size: number, from: number, own: Uint8Array) => {
  const open = [from]
  const cells: number[] = []
  while (open.length) {
    const at = open.pop()!
    if (own[at] || !land[at]) continue
    own[at] = 1
    cells.push(at)
    if (at % size) open.push(at - 1)
    if ((at + 1) % size) open.push(at + 1)
    if (at >= size) open.push(at - size)
    if (at + size < land.length) open.push(at + size)
  }
  return cells
}

const island = (land: Uint8Array, size: number) => {
  const own = new Uint8Array(land.length)
  region(land, size, (size >> 1) * size + (size >> 1), own)
  return own
}

const shaded = (heights: Float32Array, own: Uint8Array, size: number, { x, y, z }: THREE.Vector3) => {
  const cells = Math.ceil(size / COARSE)
  const out = new Uint8Array(cells * cells)
  const flat = Math.hypot(x, z)
  const [dx, dz, rise] = [(x / flat) * COARSE, (z / flat) * COARSE, (y / flat) * COARSE]
  const peak = heights.reduce((most, one) => Math.max(most, one), 0)
  for (let row = 0; row < cells; row++) for (let column = 0; column < cells; column++) {
    let [u, v, up] = [column * COARSE, row * COARSE, 0]
    while (up < peak) {
      u += dx
      v += dz
      up += rise
      if (u < 0 || v < 0 || u >= size || v >= size) break
      const at = Math.floor(v) * size + Math.floor(u)
      if (own[at] || heights[at] <= up) continue
      out[row * cells + column] = 1
      break
    }
  }
  return { cells, out }
}

const uncrumbed = (land: Uint8Array, size: number) => {
  const own = new Uint8Array(land.length)
  for (let at = 0; at < land.length; at++) {
    if (own[at] || !land[at]) continue
    const cells = region(land, size, at, own)
    if (cells.length < CRUMB) for (const cell of cells) land[cell] = 0
  }
  return land
}

const blurred = (source: Float32Array, size: number, reach: number) => {
  let from = source
  for (let pass = 0; pass < 3; pass++) {
    for (const [stride, jump] of [[1, size], [size, 1]]) {
      const to = new Float32Array(from.length)
      for (let row = 0; row < size; row++) {
        const start = row * jump
        let sum = 0
        for (let i = -reach; i < size; i++) {
          if (i + reach < size) sum += from[start + (i + reach) * stride]
          if (i - reach - 1 >= 0) sum -= from[start + (i - reach - 1) * stride]
          if (i >= 0) to[start + i * stride] = sum / (reach * 2 + 1)
        }
      }
      from = to
    }
  }
  return from
}

class Studio {
  readonly world: World
  heights: Float32Array | null = null
  readonly sheets: Record<Plate['sheet'], Projection> = { top: new Projection(TOP), view: new Projection(VIEW) }
  portrait = PORTRAIT
  readonly #at = new THREE.Vector3()
  #flat = this.sheets.top
  #wide = 100
  #high = 100
  readonly #ink = uniform(1)
  readonly #reach = uniform(2)
  readonly #twig = uniform(0.2)
  #photo: THREE.RenderPipeline
  #survey: THREE.RenderPipeline
  #lens: THREE.RenderPipeline
  #sea: THREE.Mesh | null = null
  #river: THREE.Mesh
  readonly #gear: { visible: boolean }
  readonly #bare = new THREE.RenderTarget(64, 64, { type: THREE.FloatType, format: THREE.RedFormat, depthBuffer: false })
  #depths: THREE.RenderPipeline
  #stencil: THREE.RenderPipeline
  readonly #middle = uniform(new THREE.Vector3())
  readonly #frame = uniform(new THREE.Vector4())
  readonly #body = uniform(new THREE.Vector4())
  readonly #floor = uniform(0)
  readonly #edges = uniform(new THREE.Vector4())
  readonly #slope = uniform(1)

  constructor(world: World) {
    this.world = world
    const { engine } = world
    const { ctx, sky } = engine
    const { renderer, scene, camera } = ctx
    renderer.setAnimationLoop(null)
    world.pace.enabled = false
    engine.ratio = 1
    renderer.setPixelRatio(1)
    engine.resize = () => {}
    world.paused = true
    camera.updateProjectionMatrix = () => {}
    world.rig.update = () => this.#aim()
    world.rig.look = () => {}
    const at = this.#at
    const { focus, climate } = engine
    focus.copy = () => focus.set(at.x, at.y, at.z)
    const terrain = engine.terrain.update.bind(engine.terrain)
    engine.terrain.update = () => terrain(at.x, at.z)
    const settle = climate.update.bind(climate)
    climate.update = (frame, x, z) => {
      settle({ dt: 9, time: frame.time }, x, z)
      climate.night = climate.wet = uNight.value = uWet.value = 0
    }
    const dawn = sky.update.bind(sky)
    sky.update = (state, eye) => {
      sky.spells.splice(0, sky.spells.length, { mood: MOOD, weight: 1 })
      dawn(Object.create(state, { weights: { value: NOON } }), eye)
    }
    world.car.group.visible = false
    engine.clouds.mesh.visible = sky.dome.visible = false
    for (const child of scene.children) if (HIDDEN.includes(child.name)) child.visible = false
    const waters = engine.water.group.children as THREE.Mesh[]
    const river = waters.find(({ name }) => name === 'river')!
    for (const sheet of waters) {
      const still = sheet.name.startsWith('mere')
      sheet.visible = still || sheet === river
      if (!still) continue
      sheet.material = pond(engine.maps)
      sheet.receiveShadow = true
    }
    world.physics.water.waves = () => SWELL
    this.#river = river
    river.material = stream()
    river.receiveShadow = true
    const gear = scene.getObjectsByProperty('name', 'shores').find((one) => (one as THREE.Mesh).isMesh) as THREE.Mesh | undefined
    this.#gear = gear ? (gear.material as THREE.Material) : { visible: true }
    this.#quiet()
    this.#clear()
    scene.add(pave(engine.layout))
    this.#photo = this.#develop()
    this.#survey = this.#measure()
    this.#depths = this.#strip()
    this.#stencil = this.#carve()
    this.#lens = this.#photo
    engine.pipeline.render = () => {
      camera.updateMatrixWorld()
      this.#lens.render()
    }
  }

  #quiet() {
    const { wings, sanctuary, hunt, blast, shores, engine, lair, ether, gloam, skies, rails } = this.world
    const { position } = engine.ctx.car
    for (const part of shores ? [shores.park, shores.leaps, shores.slalom] : []) {
      const play = part.update.bind(part)
      part.update = (dt) => {
        const { x, z } = position
        ;[position.x, position.z] = BAY
        play(dt)
        position.x = x
        position.z = z
      }
    }
    const { stage, beasts } = wings!
    wings!.update = ({ dt }) => {
      stage.begin()
      beasts?.ilheu.update(dt)
      beasts?.ilheu.show()
      Object.getPrototypeOf(stage).end.call(stage)
    }
    for (const show of [ether, gloam, skies, rails]) {
      if (!show) continue
      show.update = () => {}
      show.group.visible = false
    }
    if (sanctuary) for (const child of [...sanctuary.group.children]) if (child.name !== 'abrolhos') sanctuary.group.remove(child)
    if (lair) {
      lair.update = () => {}
      lair.dials.lamps.value = 1
      lair.dials.eyes.value = 1.7
      for (const child of lair.group.children) child.visible = child.name === 'skull peak'
    }
    for (const { mesh } of blast?.show.swarms ?? []) mesh.visible = false
    if (blast) blast.wreck.group.visible = false
    if (!hunt) return
    hunt.group.remove(hunt.glow.mesh, hunt.foam.mesh)
    const { troupe } = hunt
    const { kinds } = troupe.pack.meta as any
    const models = STANDING.map((kind) => kinds[kind])
    const draw = troupe.draw.bind(troupe)
    const cast = troupe.players as any[]
    troupe.draw = (camera) => {
      const all = cast.splice(0, cast.length)
      cast.push(...all.filter((one) => models.includes(one.model) && HARBOURS.some(([x, z]) => Math.hypot(one.x - x, one.z - z) < HARBOUR)))
      draw(camera)
      cast.splice(0, cast.length, ...all)
    }
  }

  #clear() {
    const { engine, plants } = this.world
    const ball = new THREE.Sphere()
    for (const biome of engine.biomes.values()) {
      for (const batch of biome.batches) {
        batch.seats.forEach((_, seat) => {
          const { center, radius } = batch.sphereAt(seat, ball)
          if (radius < 140 && beyond(center.x, center.z)) batch.show(seat, 1, false)
        })
      }
    }
    for (const data of plants?.planted.data ?? []) {
      for (let i = 0; i < data.length; i += 8) if (beyond(data[i], data[i + 2])) data[i + 3] = 0
    }
  }

  #aim() {
    const { camera, car } = this.world.engine.ctx
    const { sin, cos } = this.#flat
    const at = this.#at
    camera.up.set(0, cos, -sin)
    camera.position.set(at.x, at.y + sin * BACK, at.z + cos * BACK)
    camera.lookAt(at.x, at.y, at.z)
    camera.fov = LENS
    camera.projectionMatrix.makeOrthographic(-this.#wide / 2, this.#wide / 2, this.#high / 2, -this.#high / 2, BACK - DEEP, BACK + DEEP, camera.coordinateSystem, (camera as any).reversedDepth)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    camera.updateMatrixWorld()
    car.position.set(at.x, at.y + 4000, at.z)
    car.velocity.set(0, 0, 0)
  }

  #pass() {
    const { scenePass } = this.world.engine.pipeline
    const beauty = scenePass.getTextureNode('output')
    const depth = scenePass.getTextureNode('depth')
    const spot = () => ivec2(screenUV.mul(vec2((textureSize as any)(beauty, 0))) as any).toVar()
    return { beauty, depth, spot }
  }

  #develop() {
    const { beauty, depth, spot } = this.#pass()
    const pipeline = new THREE.RenderPipeline(this.world.engine.ctx.renderer)
    pipeline.outputColorTransform = false
    pipeline.outputNode = (Fn as any)(() => {
      const seen = release(beauty.rgb.max(0).toVar()).toVar()
      const peak = max(seen.r, max(seen.g, seen.b)).toVar()
      const over = peak.sub(0.82).max(0)
      const held = peak.min(0.82).add(over.div(over.div(0.18).add(1)))
      const shown = (sRGBTransferOETF as any)(seen.mul(held.div(max(peak, 0.0001)))).toVar()
      const golden = smoothstep(0.24, 0.1, abs(shown.r.sub(shown.g))).mul(smoothstep(0.16, 0.34, min(shown.r, shown.g).sub(shown.b)))
      shown.assign(mix(shown, min(shown.mul(vec3(1.3, 1.14, 1.12)), vec3(0.99, 0.94, 0.9)), golden))
      shown.b.assign(max(shown.b, min(shown.r, shown.g).mul(FLOOR)))
      const at = spot()
      const reach = this.#reach as any
      const bare = (texture as any)(this.#bare.texture)
      const line = float(0).toVar()
      const leafy = float(0).toVar()
      const read = (x: number, y: number) => {
        const place = at.add(ivec2(vec2(x, y).mul(reach) as any)).toVar()
        const full = depth.load(place).r.mul(2 * DEEP).toVar()
        leafy.assign(max(leafy, smoothstep(0.05, 0.3, abs(full.sub(bare.load(place).r)))))
        return full
      }
      const here = read(0, 0).toVar()
      for (const [x, y] of [[1, 0], [0, 1], [0.7, 0.7], [0.7, -0.7]]) {
        const one = read(x, y).toVar()
        const two = read(-x, -y).toVar()
        const bend = one.add(two).sub(here.mul(2)).abs()
        const fall = max(here.sub(one), here.sub(two))
        line.assign(max(line, smoothstep(0.8, 2.6, bend).mul(smoothstep(0.3, 1.3, fall))))
      }
      const ink = line.mul(mix(this.#ink as any, this.#twig as any, leafy))
      return (vec4 as any)(mix(shown, shown.mul(vec3(0.36, 0.28, 0.56)), ink), 1)
    })()
    return pipeline
  }

  #measure() {
    const { depth, spot } = this.#pass()
    const pipeline = new THREE.RenderPipeline(this.world.engine.ctx.renderer)
    pipeline.outputColorTransform = false
    const base = uniform(0)
    ;(this as any).base = base
    pipeline.outputNode = (Fn as any)(() => {
      const y = (base as any).add(DEEP).sub(depth.load(spot()).r.mul(2 * DEEP))
      const share = y.add(HIGHER).div(TALLER).clamp(0, 0.99999).mul(256).toVar()
      return vec4(floor(share).div(255), fract(share), 0, 1)
    })()
    return pipeline
  }

  #strip() {
    const { depth, spot } = this.#pass()
    const pipeline = new THREE.RenderPipeline(this.world.engine.ctx.renderer)
    pipeline.outputColorTransform = false
    pipeline.outputNode = (Fn as any)(() => (vec4 as any)(depth.load(spot()).r.mul(2 * DEEP), 0, 0, 1))()
    return pipeline
  }

  #carve() {
    const { depth, spot } = this.#pass()
    const pipeline = new THREE.RenderPipeline(this.world.engine.ctx.renderer)
    pipeline.outputColorTransform = false
    pipeline.outputNode = (Fn as any)(() => {
      const [middle, frame, body, floor] = [this.#middle, this.#frame, this.#body, this.#floor] as any[]
      const at = spot()
      const size = vec2((textureSize as any)(depth, 0)).toVar()
      const inside = (x: number, y: number) => {
        const place = at.add(ivec2(vec2(x, y).mul(this.#reach as any) as any)).toVar()
        const back = depth.load(place).r.mul(2 * DEEP).sub(DEEP).negate().toVar()
        const across = vec2(place).add(0.5).div(size).sub(0.5).mul(vec2(frame.x, frame.y.negate())).toVar()
        const px = middle.x.add(across.x)
        const py = middle.y.add(frame.z.mul(back)).add(frame.w.mul(across.y)).toVar()
        const pz = middle.z.add(frame.w.mul(back)).sub(frame.z.mul(across.y))
        return step(length(vec2(px.sub(body.x), pz.sub(body.y)) as any), body.z).mul(step(floor, py)).mul(step(py, floor.add(body.w)))
      }
      const own = inside(0, 0).toVar()
      const wider = own.toVar()
      for (let i = 0; i < 12; i++) wider.assign(max(wider, inside(Math.cos((i * Math.PI) / 6) * 1.3, Math.sin((i * Math.PI) / 6) * 1.3)))
      return (vec4 as any)(own, wider, 0, 1)
    })()
    return pipeline
  }

  #place(plate: Plate) {
    const { renderer } = this.world.engine.ctx
    this.#flat = this.sheets[plate.sheet]
    this.#face(plate.sheet)
    this.#wide = plate.wide
    this.#high = plate.high
    const { west, east, north, south } = this.#flat.sheet
    this.#edges.value.set(west, east, north, south)
    this.#slope.value = this.#flat.sin
    const x = this.#flat.sheet.west + plate.u + plate.wide / 2
    const down = this.#flat.sheet.north + plate.v + plate.high / 2
    const y = Math.max(0, this.world.engine.ground.height(x, down / this.#flat.sin))
    this.#at.set(x, y, (down + y * this.#flat.cos) / this.#flat.sin)
    const size = renderer.getSize(new THREE.Vector2())
    if (size.x !== plate.columns || size.y !== plate.rows) renderer.setSize(plate.columns, plate.rows, false)
  }

  #face(sheet: Plate['sheet']) {
    const group = this.world.lair?.group
    if (!group) return
    const { turn, lean, sink } = this.portrait
    const drawn = sheet === 'view'
    group.rotation.set(drawn ? lean : 0, drawn ? turn : TURN, 0)
    group.position.y = MIDDLE - (drawn ? sink : 0)
    group.updateMatrix()
    group.updateMatrixWorld(true)
  }

  #moor() {
    const { world } = this
    const { shores } = world
    if (!shores) return
    this.#aim()
    world.paused = false
    for (let i = 0; i < MOORED; i++) shores.winch.update(TICK)
    world.paused = true
    for (let i = 0; i < CALM; i++) shores.update(TICK)
  }

  async #settle(frames: number) {
    const { engine, sanctuary } = this.world
    engine.shadows.refresh()
    this.#moor()
    const near = Math.hypot(this.#at.x + 606, this.#at.z + 40) < 420
    for (let i = 0; i < frames || (near && sanctuary?.state !== 'ready' && i < 400); i++) {
      engine.step(1 / 60)
      await engine.pipeline.settled()
      await new Promise((done) => setTimeout(done, 0))
    }
    engine.step(1 / 60)
  }

  #page() {
    const canvas = this.world.engine.ctx.renderer.domElement as HTMLCanvasElement
    const page = new OffscreenCanvas(canvas.width, canvas.height)
    const pen = page.getContext('2d', { willReadFrequently: true })!
    pen.drawImage(canvas, 0, 0)
    return { page, pen }
  }

  async shoot(plate: Plate, { ink = 0.8, twig = 0.2, reach = 2, frames = 6 } = {}) {
    const { engine, plants } = this.world
    const { renderer } = engine.ctx
    this.#lens = this.#photo
    this.#ink.value = ink
    this.#twig.value = twig
    this.#reach.value = reach
    this.#place(plate)
    await this.#settle(frames)
    this.#bare.setSize(plate.columns, plate.rows)
    plants!.group.visible = false
    renderer.setRenderTarget(this.#bare)
    this.#lens = this.#depths
    engine.pipeline.render()
    renderer.setRenderTarget(null)
    this.#lens = this.#photo
    plants!.group.visible = true
    engine.pipeline.render()
    const { page } = this.#page()
    return encode(new Uint8Array(await (await page.convertToBlob({ type: 'image/png' })).arrayBuffer()))
  }

  async cut(sheet: Plate['sheet'], { x, z, reach, tall, lift = 0.4 }: Cut, density: number, look: { ink: number; twig: number; reach: number }) {
    const flat = this.sheets[sheet]
    const y = Math.max(0, this.world.engine.ground.height(x, z))
    const pad = 2
    const top = flat.down(y + tall, z) - reach * flat.sin - pad
    const bottom = flat.down(y, z) + reach * flat.sin + pad
    const wide = (reach + pad) * 2
    const high = bottom - top
    const plate = { sheet, u: x - wide / 2 - flat.sheet.west, v: top - flat.sheet.north, wide, high, columns: Math.round(wide * density), rows: Math.round(high * density) }
    const colour = await this.shoot(plate, look)
    const at = this.#at
    this.#middle.value.copy(at)
    this.#frame.value.set(plate.wide, plate.high, flat.sin, flat.cos)
    this.#body.value.set(x, z, reach, tall + 4)
    this.#floor.value = y + lift
    this.#lens = this.#stencil
    this.world.engine.pipeline.render()
    const mask = encode(new Uint8Array(await (await this.#page().page.convertToBlob({ type: 'image/png' })).arrayBuffer()))
    this.#lens = this.#photo
    return { colour, mask, columns: plate.columns, rows: plate.rows, base: [flat.u(x), flat.v(y, z)], foot: [wide / 2, flat.down(y, z) - top] }
  }

  async ways() {
    const { engine, plants } = this.world
    plants!.group.visible = false
    const tops = await this.#scan()
    plants!.group.visible = true
    const { names, data } = plants!.planted
    const trunks = names.flatMap((name, i) => {
      if (SPECIES[name].kind !== 'tree') return []
      const own: number[] = []
      for (let at = 0; at < data[i].length; at += 8) if (data[i][at + 3] > 0) own.push(data[i][at], data[i][at + 2])
      return own
    })
    const { packed } = waysOf(tops, this.sheets.top.wide, { ...(engine.layout as any), lanes: [...lanes.map(({ up }) => up), PIER] }, trunks)
    return { grid: encode(packed), trunks: encode(new Uint8Array(Float32Array.from(trunks).buffer)) }
  }

  async survey() {
    const heights = await this.#scan()
    this.#flood(heights, this.sheets.top.wide, this.sheets.top.sheet)
    this.heights = heights
  }

  async #scan() {
    const { wide } = this.sheets.top
    const parts = 2
    const side = wide / parts
    const heights = new Float32Array(wide * wide)
    if (this.#sea) this.#sea.visible = false
    this.#river.visible = false
    this.#gear.visible = false
    this.#lens = this.#survey
    for (let row = 0; row < parts; row++) {
      for (let column = 0; column < parts; column++) {
        this.#place({ sheet: 'top', u: column * side, v: row * side, wide: side, high: side, columns: side, rows: side })
        ;(this as any).base.value = this.#at.y
        await this.#settle(4)
        const { data } = this.#page().pen.getImageData(0, 0, side, side)
        for (let z = 0; z < side; z++) for (let x = 0; x < side; x++) heights[(row * side + z) * wide + column * side + x] = ((data[(z * side + x) * 4] + data[(z * side + x) * 4 + 1] / 255) / 256) * TALLER - HIGHER
      }
    }
    this.#river.visible = this.#gear.visible = true
    if (this.#sea) this.#sea.visible = true
    return heights
  }

  #flood(heights: Float32Array, size: number, sheet: Sheet) {
    const land = uncrumbed(Uint8Array.from(heights, (y) => (y > 0.1 ? 1 : 0)), size)
    const away = spread(land, size)
    const own = island(land, size)
    const { engine } = this.world
    const { cells, out: cast } = shaded(heights, own, size, engine.sun.position.clone().sub(engine.sun.target.position))
    const soft = blurred(Float32Array.from(land), size, 26)
    const data = new Float32Array(size * size * 4)
    for (let i = 0; i < size * size; i++) {
      data[i * 4] = Math.sqrt(away[i])
      data[i * 4 + 1] = soft[i]
      const [column, row] = [Math.floor((i % size) / COARSE), Math.floor(i / size / COARSE)]
      for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) if (cast[Math.min(cells - 1, Math.max(0, row + j)) * cells + Math.min(cells - 1, Math.max(0, column + k))]) data[i * 4 + 2] = 1
      data[i * 4 + 3] = 1
    }
    const map = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.FloatType)
    map.minFilter = map.magFilter = THREE.LinearFilter
    map.needsUpdate = true
    const noise = (engine.maps as any).noise
    const edges = this.#edges as any
    const calm = () => {
      const down = positionWorld.z.mul(this.#slope as any)
      return smoothstep(3, 48, min(min(positionWorld.x.sub(edges.x), edges.y.sub(positionWorld.x)), min(down.sub(edges.z), edges.w.sub(down))))
    }
    const material = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 })
    material.colorNode = (Fn as any)(() => {
      const xz = positionWorld.xz.toVar()
      const at = xz.sub(vec2(sheet.west, sheet.north)).div(size)
      const read = (texture as any)(map, at).toVar()
      const near = (texture as any)(noise, xz.div(60)).level(1).g.sub(0.5).toVar()
      const gap = read.r.add(near.mul(3)).toVar()
      const mass = read.g.mul(near.mul(0.34).add(1)).toVar()
      const band = (edge: number) => smoothstep(edge * 0.94, edge * 1.06, mass)
      const colour = mix(paint(SEA.abyss), paint(SEA.deep), smoothstep(0, 0.03, read.g)).toVar()
      colour.assign(mix(colour, paint(SEA.middle), band(0.055)))
      colour.assign(mix(colour, paint(SEA.shallow), max(band(0.2), smoothstep(12, 11, gap))))
      colour.assign(mix(colour, paint(SEA.shore), max(band(0.4), smoothstep(5, 4.2, gap))))
      const cell = vec2(74, 47)
      const row = floor(xz.y.div(cell.y)).toVar()
      const grid = vec2(xz.x.div(cell.x).add(fract(row.mul(0.5))), xz.y.div(cell.y)).toVar()
      const box = floor(grid).toVar()
      const seed = box.x.add(200).add(box.y.add(200).mul(401)).toVar()
      const dice = (k: number) => (hash as any)(seed.mul(7).add(k))
      const spot = fract(grid).sub(vec2(dice(1).mul(0.36).add(0.32), dice(2).mul(0.4).add(0.3))).mul(cell).toVar()
      const lobe = dice(3).mul(1.6).add(6.4).toVar()
      const lobes = step(0.5, dice(5)).add(2).mul(0.5).toVar()
      const reach = lobe.mul(lobes).toVar()
      const along = spot.x.div(lobe).add(lobes).toVar()
      const hang = abs(sin(along.mul(Math.PI))).mul(2.9).toVar()
      const drawn = smoothstep(1.35, 0.75, abs(spot.y.sub(hang))).mul(step(abs(spot.x), reach)).mul(step(dice(4), 0.5)).mul(smoothstep(20, 24, read.r))
      colour.assign(mix(colour, paint(SEA.shore), drawn.mul(0.5)))
      const far = length(xz)
      const bead = (fract as any)((atan as any)(xz.y, xz.x).mul(BUOYS / GAP)).sub(0.5).mul(GAP)
      const ring = smoothstep(2.1, 1.5, length(vec2(bead as any, far.sub(BUOYS)))).mul(smoothstep(6, 9, read.r))
      colour.assign(mix(colour, paint(SEA.foam), max(ring.mul(0.75), smoothstep(2.2, 1.5, read.r.add(near.mul(1.4))))))
      return mix(paint(SEA.abyss), colour, calm())
    })()
    ;(material as any).receivedShadowNode = (Fn as any)(([shade]: any) => {
      const at = positionWorld.xz.sub(vec2(sheet.west, sheet.north)).div(size)
      return mix(float(1), shade, (texture as any)(map, at).b.mul(calm()).mul(SHADE))
    })
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), material)
    sea.name = 'map sea'
    sea.receiveShadow = true
    sea.frustumCulled = false
    engine.ctx.scene.add(sea)
    this.#sea = sea
  }
}

const open = async () => {
  await until(() => !!(window as any).__ready)
  const world = (window as any).__world as World
  await world.sea
  await Promise.all([...world.regions.data.keys()].map((id) => world.regions.load(id)))
  await until(() => world.regions.ready.size >= world.regions.data.size)
  await world.engine.sky.load('praia')
  const studio = new Studio(world)
  await studio.survey()
  Object.assign(window, { __studio: studio })
}
open().catch((error) => {
  console.error(error)
  Object.assign(window, { __broken: String(error?.stack ?? error) })
})
