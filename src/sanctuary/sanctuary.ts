import * as THREE from 'three/webgpu'
import { rest } from '../core/rest.ts'
import { tempo } from '../core/tempo.ts'
import type { Fleet } from '../hunt/pact.ts'
import type { Frame, Text } from '../types.ts'
import type { World } from '../world/world.ts'
import { ADULT, DRAGON_BONES, Dragon } from '../wings/sky/dragon.ts'
import { Spray } from '../wings/sea/spray.ts'
import { createAir, type Air } from './air.ts'
import { Body } from './body.ts'
import { openCrate, type Crate, type Cut } from './crate.ts'
import { Giant, breadth, crest, strength, type Cue } from './giant.ts'
import { Children } from './life.ts'
import { Gloom } from './mood.ts'
import { ARCH, CENTRE, LEE, REACH, SPAN, TAU, clamp, damp, dice, mix, polar, smooth, type Plan } from './plan.ts'
import { airSkin, basketSkin, caustics, createDials, giantSkin, hallSkin, waterSkin, type Dials } from './skin.ts'
import { Storm } from './storm.ts'
import { Tide } from './tide.ts'

type Host = Omit<World, 'hunt'> & { hunt?: { fleet: Fleet } | null }

const WAKES: Text = { pt: 'Abrolhos abriu um olho', en: 'Abrolhos opened one eye' }
const CALL: Text = { pt: 'Buzine na testa de Abrolhos', en: 'Honk on the forehead of Abrolhos' }
const LOFT: Text = { pt: 'Ele levanta você até o alto da neblina', en: 'He lifts you above the fog' }
const FED: Text = { pt: 'O filhote mergulhou atrás do peixe', en: 'The little one dived for the fish' }
const NOSE = [52.5, 15.3, 10.6]
const FLYERS = 6

const spot = { x: 0, y: 0, z: 0 }
const held = new Float64Array(3)
const gaze = new THREE.Vector3()
const matrix = new THREE.Matrix4()
const place = new THREE.Vector3()
const quat = new THREE.Quaternion()
const full = new THREE.Vector3(SPAN, SPAN, SPAN)
const UP = new THREE.Vector3(0, 1, 0)
const ASIDE = 0.3
const SWAP = { low: [330, 400], medium: [430, 520], high: [470, 560], ultra: [470, 560] }

const LAYOUT: Record<'hall' | 'water', [string, number, any][]> = {
  hall: [
    ['position', 4, Int16Array],
    ['normal', 4, Int8Array],
    ['color', 4, Uint8Array],
    ['glow', 4, Uint8Array]
  ],
  water: [
    ['position', 4, Int16Array],
    ['flow', 4, Int16Array]
  ]
}

function stub(kind: 'hall' | 'water') {
  const geometry = new THREE.BufferGeometry()
  for (const [name, size, Kind] of LAYOUT[kind]) geometry.setAttribute(name, new THREE.BufferAttribute(new Kind(3 * size), size, true))
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array([0, 1, 2]), 1))
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4)
  return geometry
}

export class Sanctuary {
  readonly group = new THREE.Group()
  readonly giant: Giant
  readonly tide: Tide
  readonly dials: Dials
  readonly gloom = new Gloom()
  readonly body: Body
  readonly plan: Plan
  readonly storm: Storm
  children: Children | null = null
  state: 'far' | 'loading' | 'ready' = 'far'
  solid: 'none' | 'loading' | 'ready' = 'none'
  inside = 0
  #world: Host
  #cut: Cut
  #mesh: THREE.Mesh
  #air: Air
  #cards: THREE.Mesh
  #skins: { hall: THREE.Material; water: THREE.Material; basket: THREE.Material }
  #stubs: THREE.Object3D[] = []
  #inner = new THREE.Group()
  #hall: THREE.Mesh | null = null
  #water: THREE.Mesh | null = null
  #baskets: THREE.InstancedMesh | null = null
  #crate: Crate | null = null
  #was: Float32Array
  #off: (() => void)[] = []
  #detach: (() => void) | null = null
  #flyers: Dragon[] = []
  #circling = new Float32Array(FLYERS)
  #stage: any = null
  #spray: Spray
  #far = 1e4
  #eyeFar = 1e4
  #sea = 0
  #noted = false
  #hinted = false
  #watched = 0
  #excited = 0
  #near = false
  #creak = 4
  #fall = 0
  #hollow = 0
  #flying = false
  #struck = new Set<object>()
  #freed = new Set<string>()
  #random = dice(777)
  #textures: THREE.Texture[] = []
  #begun = false
  #told = false
  #owed = ''
  #growl = 0
  #patience = 0

  static async create(world: World): Promise<Sanctuary> {
    const { ctx } = world.engine
    const dials = createDials()
    const [data, storm] = await Promise.all([ctx.assets.binary('sanctuary/giant.bin'), Storm.create(ctx, world.engine.sky, dials)])
    const crate = await openCrate(data, CENTRE)
    ctx.assets.forget('sanctuary/giant.bin')
    return new Sanctuary(world as Host, crate, dials, storm)
  }

  private constructor(world: Host, crate: Crate, dials: Dials, storm: Storm) {
    const { ctx } = world.engine
    this.#world = world
    this.plan = crate.meta
    this.giant = new Giant(crate.meta)
    this.giant.cue = (cue) => this.#heard(cue)
    this.dials = dials
    this.storm = storm
    this.body = new Body(world.physics, this.giant)
    this.tide = new Tide(
      crate.meta,
      [2, 3].map((nest) => {
        const [deg, r] = crate.meta.nests[nest]
        const [x, , z] = polar(deg, r - 6)
        return [x, z]
      })
    )
    this.tide.cue = (cue, index, x, z) => this.#stirred(cue, index, x, z)
    this.#spray = new Spray(ctx, () => world.weather)
    const share = { low: 0.45, medium: 0.7, high: 1, ultra: 1.2 }[ctx.quality.tier]
    const lace = caustics(dice(505))
    const hall = hallSkin(this.dials)
    this.#textures.push(lace, hall.map)
    this.#skins = { hall: hall.material, water: waterSkin(this.dials, lace), basket: basketSkin(this.dials) }
    this.#cut = crate.meshes.giant
    this.#mesh = new THREE.Mesh(this.#cut.geometry, giantSkin(this.dials, lace))
    this.#mesh.name = 'abrolhos'
    this.#mesh.receiveShadow = true
    this.#mesh.castShadow = true
    this.#air = createAir(crate.meta, share)
    this.#cards = new THREE.Mesh(this.#air.geometry, airSkin(this.dials, lace))
    this.#cards.name = 'sanctuary air'
    this.#cards.renderOrder = 6
    this.#was = this.giant.spine.rows.slice()
    for (const group of [this.group, this.#inner]) {
      group.matrixAutoUpdate = false
      group.position.set(CENTRE.x, CENTRE.y, CENTRE.z)
      group.updateMatrix()
    }
    this.group.name = 'sanctuary'
    this.#inner.name = 'sanctuary hall'
    const one = new THREE.Mesh(stub('hall'), this.#skins.hall)
    one.castShadow = one.receiveShadow = true
    const two = new THREE.Mesh(stub('water'), this.#skins.water)
    two.renderOrder = 5
    const three = new THREE.InstancedMesh(stub('hall'), this.#skins.basket, 3)
    three.receiveShadow = true
    this.#stubs.push(one, two, three)
    this.group.add(this.#mesh, this.storm.mesh, this.#cards, ...this.#stubs)
    for (const mesh of this.group.children) {
      mesh.matrixAutoUpdate = false
      mesh.frustumCulled = false
    }
    this.#dial()
    this.#listen()
    this.#shelter()
  }

  get car() {
    return this.#world.engine.ctx.car
  }

  #listen() {
    const { events } = this.#world.engine.ctx
    this.#off.push(
      events.on('horn', () => {
        if (this.#far > 400) return
        this.giant.horn()
        if (this.inside > 0.5) this.children?.sing()
      }),
      events.on('impact', ({ force, position }) => {
        if (force > 0.35 && this.inside < 0.4 && this.#touches(position)) this.giant.poke(clamp(force, 0.4, 1.2))
      }),
      events.on('crash', ({ position }) => {
        if (this.inside < 0.4 && this.#touches(position)) this.giant.poke(1)
      }),
      events.on('boom', ({ position, radius }) => {
        const far = Math.hypot(position.x - CENTRE.x, position.z - CENTRE.z)
        if (far > 62 + radius || position.y > 90) return
        this.giant.poke(1.4)
        this.children?.hush(position.x, position.y, position.z)
      }),
      events.on('rescue', ({ id }) => {
        if (this.#freed.has(id)) return
        this.#freed.add(id)
        this.children?.welcome()
      }),
      events.on('respawn', () => {
        this.giant.aboard = false
      })
    )
    this.#detach = this.#world.physics.attach({
      before: (sim: number) => this.#before(sim),
      frame: (alpha: number) => this.#blend(alpha)
    } as any)
    this.#world.engine.sky.spells.push(this.gloom)
  }

  #shelter() {
    const { engine, physics } = this.#world
    const lee = (engine.water as any).lee
    if (lee) lee.value.set(CENTRE.x, CENTRE.z, LEE.inner, LEE.outer)
    const water = (physics as any).water
    const open = water.waves
    const [one, two] = this.giant.rings
    water.waves = (x: number, z: number, time: number) => {
      const far = Math.hypot(x - CENTRE.x, z - CENTRE.z)
      const high = open(x, z, time)
      if (far > 240) return high
      return (lee || far > LEE.outer ? high : high * smooth(LEE.inner, LEE.outer, far)) + crest(one, far) + crest(two, far)
    }
    this.#off.push(() => {
      water.waves = open
    })
  }

  #before(sim: number) {
    if (this.#far > 700) return
    const { giant, body, tide } = this
    const { vehicle, physics } = this.#world
    const step = physics.step
    const own = vehicle.body
    const at = own.translation()
    const { sense } = giant
    sense.x = at.x - CENTRE.x
    sense.y = at.y
    sense.z = at.z - CENTRE.z
    sense.speed = this.car.speed
    sense.afloat = !!this.car.afloat
    sense.near = this.#far < 650
    giant.board()
    this.#was.set(giant.spine.rows)
    giant.step(step)
    if (body.ready && this.#far < 190) {
      body.carry(own, giant.aboard, sim, this.car.throttle < 0.05 && this.car.brake < 0.05)
      body.follow()
    }
    tide.step(step, giant, own, sense.afloat, this.state === 'ready' && this.#far < 90)
  }

  #blend(alpha: number) {
    if (this.#far > 700) return
    const { rows } = this.giant.spine
    const was = this.#was
    const list = this.dials.bones.array as THREE.Vector4[]
    for (let i = 0; i < list.length; i++) {
      const k = i * 4
      list[i].set(mix(was[k], rows[k], alpha), mix(was[k + 1], rows[k + 1], alpha), mix(was[k + 2], rows[k + 2], alpha), mix(was[k + 3], rows[k + 3], alpha))
    }
  }

  #dial() {
    const { giant, dials } = this
    const { rows } = giant.spine
    if (this.#far > 700) (dials.bones.array as THREE.Vector4[]).forEach((v, i) => v.fromArray(rows, i * 4))
    const blades = dials.blades.array as THREE.Vector4[]
    for (let k = 0; k < 40; k++) {
      const [x, y, z] = giant.root(k)
      blades[k].set(x, y, z, giant.blades[k])
    }
    dials.breath.value = giant.phase
    dials.swell.value = (0.5 + 0.5 * Math.sin(giant.phase * TAU)) * 0.34
    dials.pulse.value = 1 + giant.voice * 1.6
    dials.voice.value = giant.voice
    dials.call.value = giant.call
    dials.shiver.value = giant.shiver
    dials.drip.value = giant.drip
    dials.wake.value = giant.wake
    dials.surge.value = giant.surge
    dials.geysers.value.fromArray(this.tide.geysers)
    const rings = dials.rings.array as THREE.Vector4[]
    giant.rings.forEach((ring, i) => {
      const k = strength(ring)
      rings[i].set(ring.live ? ring.radius : 1, ring.tall * k, breadth(ring), k)
    })
    giant.spine.point(NOSE[0], NOSE[1], NOSE[2], held)
    dials.nose.value.set(held[0], held[1], held[2], giant.quiet ? 0.2 : 1)
  }

  #level(force = false) {
    this.#mesh.castShadow = this.#eyeFar < REACH.shade
    const { camera, quality } = this.#world.engine.ctx
    const { elements } = camera.matrixWorld
    const [close, away] = SWAP[quality.tier]
    const ahead = (camera.position.x - CENTRE.x) * elements[8] + (camera.position.z - CENTRE.z) * elements[10]
    const near = this.#eyeFar < (ahead > this.#eyeFar * ASIDE ? (this.#near ? away : close) : ((close + away) / 2) * (this.#near ? 1.03 : 0.97))
    if (near === this.#near && !force) return
    this.#near = near
    const [start, count] = this.#cut.ranges[near ? 'near' : 'far']
    this.#cut.geometry.setDrawRange(start, count)
  }

  async #open() {
    this.state = 'loading'
    const { engine } = this.#world
    const { assets } = engine.ctx
    const crate = await openCrate(await assets.binary('sanctuary/hall.bin'), CENTRE)
    assets.forget('sanctuary/hall.bin')
    const { hall, water } = crate.meshes
    const room = new THREE.BufferGeometry()
    const cage = new THREE.BufferGeometry()
    for (const geometry of [room, cage]) {
      for (const [name, attribute] of Object.entries(hall.geometry.attributes)) geometry.setAttribute(name, attribute as THREE.BufferAttribute)
      geometry.setIndex(hall.geometry.index)
      geometry.boundingSphere = hall.geometry.boundingSphere
      geometry.boundingBox = hall.geometry.boundingBox
    }
    room.setDrawRange(...(hall.ranges.near as [number, number]))
    cage.setDrawRange(...(hall.ranges.basket as [number, number]))
    this.#hall = new THREE.Mesh(room, this.#skins.hall)
    this.#hall.name = 'sanctuary walls'
    this.#hall.castShadow = this.#hall.receiveShadow = true
    this.#water = new THREE.Mesh(water.geometry, this.#skins.water)
    this.#water.name = 'sanctuary water'
    this.#water.renderOrder = 5
    this.#baskets = new THREE.InstancedMesh(cage, this.#skins.basket, 3)
    this.#baskets.name = 'sanctuary baskets'
    this.#baskets.receiveShadow = true
    this.#baskets.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60)
    this.#float()
    for (const mesh of [this.#hall, this.#water, this.#baskets]) {
      mesh.matrixAutoUpdate = false
      this.#inner.add(mesh)
    }
    const pause = rest()
    if (pause) await pause
    await engine.enter(this.#inner)
    this.#crate = crate
    this.state = 'ready'
  }

  async #harden() {
    const { solids } = this.#crate!
    this.solid = 'loading'
    for (const list of [solids.outside, solids.inside])
      for (const spec of list) {
        const pause = rest()
        if (pause) await pause
        this.body.add([spec])
      }
    this.body.head(solids.head, solids.jaw)
    this.solid = 'ready'
    this.#crate = null
  }

  #settleIn(stage: any) {
    this.#stage = stage
    const { plan } = this
    this.children = new Children(plan, stage, {
      sneeze: (x, y, z, yaw) => this.#sneeze(x, y, z, yaw),
      splash: (x, y, z, power) => {
        this.#spray.burst(x, y, z, power)
        this.#say('splash', x, y, z, 0.4 * power, 1.2, 14)
      },
      chirp: (x, y, z, high) => this.#say('bird', x, y, z, 0.5, 0.42 * high, 16)
    })
    for (const id of this.#world.ui.achievements?.ledger.items('freed') ?? []) this.#freed.add(id)
    for (let i = 0; i < this.#freed.size; i++) this.children.welcome()
    const bones = stage.bones('dragon', DRAGON_BONES)
    for (let i = 0; i < FLYERS; i++) this.#flyers.push(new Dragon({ ...ADULT, size: 5.2 + (i % 3) }, bones, 1 + (i % 3)))
    const end = stage.end.bind(stage)
    stage.end = () => {
      this.#cast()
      end()
    }
    this.#off.push(() => {
      delete stage.end
    })
  }

  #cast() {
    const stage = this.#stage
    if (this.children && this.state === 'ready' && this.#eyeFar < 95) this.children.show(stage)
    for (let i = 0; i < FLYERS; i++) if (this.#circling[i] > 0.02 && this.#eyeFar < 900) this.#flyers[i].show(stage)
  }

  #soar(dt: number) {
    if (!this.#stage || this.#eyeFar > 900) return
    const { car } = this
    this.#excited = Math.max(0, this.#excited - dt)
    held[0] = car.position.x
    held[1] = car.position.y
    held[2] = car.position.z
    const time = this.giant.time
    for (let i = 0; i < FLYERS; i++) {
      const want = i < 2 || this.#excited > 0 ? 1 : 0
      this.#circling[i] += (want - this.#circling[i]) * damp(0.55, dt)
      const out = this.#circling[i]
      if (out < 0.02) continue
      const flyer = this.#flyers[i]
      const way = i % 2 ? -1 : 1
      const pace = (0.135 + (i % 3) * 0.02) * (1 + this.#excited * 0.012)
      const turn = way * (time * pace) + i * 1.9
      const r = (66 + (i % 3) * 13 + Math.sin(time * 0.17 + i) * 6) * mix(0.35, 1, out)
      const x = Math.cos(turn) * r
      const z = Math.sin(turn) * r
      const y = mix(44, 62 + (i % 4) * 15, out) + Math.sin(time * 0.31 + i * 2) * 5
      const { spot: own } = flyer
      const px = own[0]
      const pz = own[2]
      const py = own[1]
      own[0] = CENTRE.x + x
      own[1] = y
      own[2] = CENTRE.z + z
      const vx = own[0] - px
      const vz = own[2] - pz
      if (vx * vx + vz * vz > 1e-6 && vx * vx + vz * vz < 9) flyer.yaw = Math.atan2(-vx, -vz)
      flyer.climbing = clamp((y - py) / Math.max(dt, 1e-3) / 9, -0.5, 0.5)
      flyer.turning = way * -0.2
      flyer.roll = way * 0.38
      flyer.pitch = flyer.climbing * 0.5
      flyer.extra.near = false
      flyer.update(dt, held as any)
      if (this.#excited > 24 && this.#random() < dt * 0.35) flyer.call = 1
    }
  }

  #say(name: any, x: number, y: number, z: number, volume: number, rate: number, near: number, tone?: number) {
    spot.x = x
    spot.y = y
    spot.z = z
    const options: any = { position: spot, volume, rate, near }
    if (tone) options.tone = tone
    this.#world.audio.play(name, options)
  }

  #organ(chord: number[], volume: number, near: number, tone: number) {
    this.giant.spine.point(NOSE[0], NOSE[1] - 4, NOSE[2] - 6, held)
    for (const rate of chord) this.#say('horn', CENTRE.x + held[0], held[1], CENTRE.z + held[2], volume, rate, near, tone)
  }

  #toast(text: Text) {
    this.#world.engine.ctx.events.emit('toast', { text })
  }

  #touches({ x, y, z }: { x: number; y: number; z: number }) {
    if (y > 32) return false
    const far = Math.hypot(x - CENTRE.x, z - CENTRE.z)
    return far > 34 && far < 92
  }

  #tell(act: string) {
    if (!this.#told) {
      if (!this.#owed) this.#patience = 12
      this.#owed = act
      return
    }
    this.giant.spine.point(NOSE[0], NOSE[1], NOSE[2], held)
    this.#world.engine.ctx.events.emit('dragon', { kin: 'abrolhos', act, position: { x: CENTRE.x + held[0], y: held[1], z: CENTRE.z + held[2] } })
  }

  #heard(cue: Cue) {
    const { rig } = this.#world
    const calm = this.#world.ui.settings.reduced
    if (cue !== 'inhale' && cue !== 'grunt') this.#tell(cue)
    if (cue === 'grunt') {
      this.#organ([0.15, 0.2], 0.75, 50, 420)
      this.#say('stone', CENTRE.x + 55, 12, CENTRE.z - 4, 0.6, 0.35, 45)
      if (!calm) rig.kick(0.12)
      this.#creaks(3)
      this.#trickle()
    } else if (cue === 'eye') {
      this.#organ([0.17], 0.8, 60, 300)
      this.#say('stone', CENTRE.x + 57, 13, CENTRE.z - 1, 0.7, 0.4, 40)
      this.#toast(WAKES)
    } else if (cue === 'answer') {
      this.#organ([0.21, 0.264, 0.315, 0.42], 0.95, 90, 1500)
      if (!calm) rig.kick(0.14)
      this.#creaks(5)
    } else if (cue === 'inhale') {
      this.#organ([0.13], 0.6, 90, 260)
      this.#say('splash', CENTRE.x + 52, 6, CENTRE.z - 14, 1, 0.45, 70)
      this.#creaks(3)
    } else if (cue === 'roar') {
      this.#creaks(3)
      this.#say('thump', CENTRE.x + 40, 8, CENTRE.z, 0.6, 0.24, 220)
      this.#organ([0.105, 0.14, 0.158, 0.21], 0.72, 260, 2400)
      this.#growl = 0
      this.#excited = 45
      if (!calm && this.#far < 320) rig.kick(0.55 * (1 - this.#far / 400))
    } else if (cue === 'rise') {
      this.#organ([0.158, 0.236], 0.7, 60, 700)
      this.#say('splash', CENTRE.x + 50, 6, CENTRE.z - 24, 0.8, 0.5, 60)
      this.#toast(LOFT)
    } else if (cue === 'down') this.#organ([0.14], 0.5, 60, 400)
    else if (cue === 'rest') this.#say('thump', CENTRE.x + 52, 8, CENTRE.z, 0.7, 0.3, 50)
  }

  #rumble(dt: number) {
    const { act, clock } = this.giant
    if (act !== 'roar' || clock < 2.6 || clock > 6.3) return
    this.#growl -= dt
    if (this.#growl > 0) return
    this.#growl = 0.55 + this.#random() * 0.35
    const bend = this.#random() * 0.09
    this.#organ([0.297 + bend, 0.42 + bend, 0.59 + bend], 0.62, 240, 5200)
  }

  #creaks(count: number) {
    for (let i = 0; i < count; i++) {
      const [x, y, z] = this.giant.root(Math.floor(this.#random() * 40))
      this.#say(i % 2 ? 'wood' : 'stone', CENTRE.x + x, y + 12, CENTRE.z + z, 0.5, 0.24 + this.#random() * 0.2, 45, 900)
    }
  }

  #stirred(cue: string, index: number, x: number, z: number) {
    const px = CENTRE.x + x
    const pz = CENTRE.z + z
    if (cue === 'burst') {
      this.#say('splash', px, 2, pz, 0.7, 0.8, 16)
      if (this.#far < 60) this.#spray.burst(px, 0.2, pz, 2.2)
    } else if (cue === 'warm') this.#say('drip', px, 0.5, pz, 0.7, 0.5, 14)
    else if (cue === 'wave') {
      const { rig, ui } = this.#world
      if (!ui.settings.reduced) rig.kick(index ? 0.12 : 0.42)
      this.#say('splash', x, 1, z, index ? 0.35 : 1, index ? 1 : 0.6, 20)
      if (!index) this.#spray.burst(x, 0.3, z, 2.4)
    } else if (cue === 'feed') {
      const nest = [2, 3][index]
      if (this.children?.feed(nest, x, z)) this.#toast(FED)
    }
  }

  #sneeze(x: number, y: number, z: number, yaw: number) {
    this.#say('ember', x, y, z, 0.8, 1.7, 14)
    this.#say('soft', x, y, z, 0.35, 2, 12)
    const count = this.#world.ui.settings.reduced ? 5 : 13
    for (let i = 0; i < count; i++) {
      const a = yaw + (this.#random() - 0.5) * 0.9
      const v = 3.5 + this.#random() * 5
      this.#spray.spark(x, y, z, -Math.sin(a) * v, 1 + this.#random() * 2.6, -Math.cos(a) * v, 0.09 + this.#random() * 0.1, 0.7 + this.#random() * 0.7, 0, 5)
    }
    this.#spray.ash(x, y, z, -Math.sin(yaw) * 1.6, 0.8, -Math.cos(yaw) * 1.6, 0.8, 0.9)
  }

  #float() {
    const mesh = this.#baskets
    if (!mesh) return
    this.tide.baskets.forEach((basket, i) => {
      const down = basket.sunk > 0 ? smooth(26, 24.6, basket.sunk) * 4 - smooth(1.2, 0, basket.sunk) * 4 : 0
      quat.setFromAxisAngle(UP, basket.turn)
      place.set(basket.x, 0.32 - down + Math.sin(this.giant.time * 1.7 + i * 2) * 0.05, basket.z)
      mesh.setMatrixAt(i, matrix.compose(place, quat, full))
    })
    mesh.instanceMatrix.needsUpdate = true
  }

  #hunters(dt: number) {
    const list = this.#world.hunt?.fleet?.quarries
    if (!list?.length) return
    const { giant } = this
    this.#watched -= dt
    if (this.#watched < 0) {
      this.#watched = 1.2
      for (const ship of list) {
        if (!ship.sound && (ship.y < -2.2 || Math.hypot(ship.vx, ship.vz) < 0.4)) continue
        const far = Math.hypot(ship.x - CENTRE.x, ship.z - CENTRE.z)
        if (far < 200 && (giant.act === 'sleep' || giant.act === 'peek') && giant.wait < 255) {
          giant.roar(ship.x - CENTRE.x, ship.z - CENTRE.z)
          break
        }
      }
    }
    const ring = giant.rings[0]
    if (!ring.live) {
      this.#struck.clear()
      return
    }
    for (const ship of list) {
      const far = Math.hypot(ship.x - CENTRE.x, ship.z - CENTRE.z)
      if (far > ring.radius || this.#struck.has(ship)) continue
      this.#struck.add(ship)
      spot.x = CENTRE.x
      spot.y = 0
      spot.z = CENTRE.z
      ship.hit('wave', spot, clamp(1.4 - far / 220, 0.4, 1.2))
    }
  }

  #weather(dt: number, r: number) {
    const { car, gloom, dials } = this
    const { position } = car
    const hall = r < 60 && position.y < 60
    const tunnel = smooth(56, 42, r) * (position.y < 12 ? 1 : 0)
    const high = smooth(41, 35, r) * (position.y < 48 ? 1 : 0)
    const want = hall ? Math.max(tunnel, high) : 0
    this.inside += (want - this.inside) * damp(2.4, dt)
    const sea = car.airborne ? this.#sea : car.afloat || r < 75 ? 1 : 0.32
    this.#sea += (sea - this.#sea) * damp(0.8, dt)
    const near = 1 - smooth(REACH.dark, REACH.silent, r)
    const lofty = r < 80 ? 1 : 1 - smooth(18, 60, position.y)
    const weight = near * this.#sea * lofty
    const called = 0.9 * this.giant.storm * (1 - smooth(250, 360, r))
    gloom.weight += (Math.max(weight, called) - gloom.weight) * damp(1.6, dt)
    if (Math.abs(this.inside - gloom.inside) > 0.002) gloom.settle(this.inside)
    dials.inside.value = this.inside
    const hollow = Math.max(0.74 * smooth(0.04, 0.9, this.inside), 0.72 * smooth(0.55, 0.95, gloom.weight))
    if (hollow || this.#hollow) this.#world.audio.tunnel = this.#hollow = hollow
    dials.fog.value = mix(0.75, 1, gloom.weight) * (1 - this.inside)
    dials.mist.value.setRGB(mix(0.52, 0.27, gloom.weight), mix(0.56, 0.34, gloom.weight), mix(0.66, 0.44, gloom.weight))
    dials.lamps.value = 0.92 + 0.05 * Math.sin(this.giant.time * 7.3) + 0.04 * Math.sin(this.giant.time * 12.1)
    dials.amber.value = 1
    if (r < 236 && gloom.weight > 0.12 && !this.#noted && this.#sea > 0.6) {
      this.#noted = true
      this.#organ([0.12], 1, 160, 320)
    }
    if (r > 420) this.#noted = false
  }

  #regard(r: number) {
    const { giant } = this
    if (r > 420 || this.inside > 0.3 || giant.aboard) return
    const { act } = giant
    const calls = act === 'roar' || act === 'answer' || act === 'glare' || act === 'peek'
    if (!calls && r < 64) return
    if (calls) {
      giant.spine.point(NOSE[0], NOSE[1], NOSE[2] - 12, held)
      if (act === 'roar') held[1] += 9
    }
    else {
      held[0] = 0
      held[1] = mix(24, 84, smooth(70, 210, r))
      held[2] = 0
    }
    spot.x = CENTRE.x + held[0]
    spot.y = held[1]
    spot.z = CENTRE.z + held[2]
    this.#world.rig.heed(spot)
  }

  #sees(r: number, camera: THREE.Camera) {
    const { giant } = this
    if (r > 130 || giant.act !== 'sleep') return false
    const { centre } = giant.spine.eyes[giant.sense.x < 44 ? 1 : 0]
    giant.spine.point(centre[0], centre[1], centre[2], held)
    const [ex, ey, ez] = held
    gaze.set(CENTRE.x + ex, ey, CENTRE.z + ez).project(camera)
    if (Math.abs(gaze.x) > 0.82 || Math.abs(gaze.y) > 0.9 || gaze.z > 1) return false
    const cx = camera.position.x - CENTRE.x
    const cy = camera.position.y
    const cz = camera.position.z - CENTRE.z
    const dx = ex - cx
    const dy = ey - cy
    const dz = ez - cz
    const long = dx * dx + dy * dy + dz * dz
    for (let i = 0; i < (ARCH.length - 1) * 4; i++) {
      const a = ARCH[i >> 2]
      const b = ARCH[(i >> 2) + 1]
      const k = (i & 3) / 4
      const x = mix(a[0], b[0], k) - cx
      const y = mix(a[1], b[1], k) - cy
      const z = mix(a[2], b[2], k) - cz
      const t = Math.min(1, Math.max(0, (x * dx + y * dy + z * dz) / long))
      if (Math.hypot(x - dx * t, y - dy * t, z - dz * t) < mix(a[3], b[3], k)) return false
    }
    return true
  }

  #settleDebts(dt: number) {
    if (!this.#owed) return
    this.#patience -= dt
    if (this.#patience > 0 && this.inside < 0.6) return
    const act = this.#owed
    this.#told = true
    this.#owed = ''
    this.#tell(act)
  }

  update(frame: Frame) {
    const { dt } = frame
    if (!this.#begun) {
      this.#begun = true
      for (const mesh of this.#stubs) {
        this.group.remove(mesh)
        ;(mesh as THREE.Mesh).geometry.dispose()
      }
      this.#stubs.length = 0
      this.#level(true)
    }
    const { giant, dials } = this
    const { engine, ui } = this.#world
    const { camera } = engine.ctx
    const { position, velocity } = this.car
    const x = position.x - CENTRE.x
    const z = position.z - CENTRE.z
    const r = Math.hypot(x, z)
    this.#far = r
    this.#eyeFar = Math.hypot(camera.position.x - CENTRE.x, camera.position.z - CENTRE.z)
    giant.calm = ui.settings.reduced
    dials.still.value = ui.settings.reduced ? 0.3 : 1
    if (r > 700) giant.step(dt)
    if (this.state === 'far' && r < REACH.load) void this.#open().catch((error) => (console.warn('sanctuary', error), (this.state = 'far')))
    if (this.state === 'ready' && this.solid === 'none' && r < REACH.solid) void this.#harden()
    this.#level()
    this.#weather(dt, r)
    this.#hunters(dt)
    this.#regard(r)
    this.#rumble(dt)
    giant.sense.sees = this.#sees(r, camera)
    this.#settleDebts(dt)
    const ringing = giant.rings[0].live || giant.rings[1].live
    if (this.#hall) {
      const seen = this.#eyeFar < 215
      this.#hall.visible = seen
      this.#hall.castShadow = this.#eyeFar < 62
      this.#baskets!.visible = this.#eyeFar < 60
      this.#water!.visible = seen || ringing
    }
    const both = this.#eyeFar < 62
    const [from, count] = this.#eyeFar < 34 ? this.#air.inside : this.#air.outside
    this.#cards.visible = this.#eyeFar < 620
    this.#air.geometry.setDrawRange(from, both && this.#eyeFar >= 34 ? count + this.#air.inside[1] : count)
    this.#dial()
    this.storm.update(dt, camera.position, this.inside, giant.voice * 0.9 + giant.wake * 0.3)
    const stage = this.#world.wings?.stage
    if (stage && !this.#stage) this.#settleIn(stage)
    this.#spray.time = frame.time
    this.#soar(dt)
    if (r < 95 && this.state === 'ready') {
      this.tide.drift(dt, x, position.y, z, velocity.x, velocity.z)
      this.#float()
      this.children?.update(dt, position)
      this.#steam(dt)
    }
    if (!this.car.airborne) this.#flying = false
    else if (!this.#flying && r > 57 && r < 68 && x < -50 && position.y > 38 && this.car.speed > 9) {
      this.#flying = true
      if (!ui.settings.reduced) tempo.slow(0.4, 0.5, 0.1, 0.5)
    }
    if (giant.aboard && !this.#hinted && giant.act === 'sleep') {
      this.#hinted = true
      this.#toast(CALL)
    }
    if (r > 150) this.#hinted = false
    this.#creak -= dt
    if (this.#creak < 0 && r < 170) {
      this.#creak = 4 + this.#random() * 5
      this.#creaks(1)
      if (this.#eyeFar < 80 && this.inside < 0.5) this.#trickle()
    }
  }

  #trickle() {
    const [x, y, z] = this.giant.root(8 + Math.floor(this.#random() * 16))
    for (let i = 0; i < 7; i++) this.#spray.dust(CENTRE.x + x * 1.05 + this.#random() * 2, y + 6 + this.#random() * 8, CENTRE.z + z * 1.05 + this.#random() * 2, 0, -0.6, 0, 0.12 + this.#random() * 0.1, 2.4, this.#random() * 0.8)
  }

  #steam(dt: number) {
    const { tide, plan } = this
    for (let i = 0; i < 3; i++) {
      if (tide.geysers[i] < 2.4) continue
      this.#fall += dt * 16
      while (this.#fall > 1) {
        this.#fall -= 1
        const a = this.#random() * TAU
        const [gx, gz] = plan.geysers[i]
        this.#spray.drop(CENTRE.x + gx + Math.cos(a), tide.geysers[i] + 0.4, CENTRE.z + gz + Math.sin(a), Math.cos(a) * 2.6, 2.4, Math.sin(a) * 2.6, 0.14 + this.#random() * 0.14, 1.3)
      }
    }
  }

  dispose() {
    for (const off of this.#off) off()
    this.#detach?.()
    this.body.drop()
    if (this.#hollow) this.#world.audio.tunnel = 0
    const { spells } = this.#world.engine.sky
    const at = spells.indexOf(this.gloom)
    if (at >= 0) spells.splice(at, 1)
    this.group.removeFromParent()
    this.#inner.removeFromParent()
    for (const root of [this.group, this.#inner])
      root.traverse((item) => {
        const mesh = item as THREE.Mesh
        mesh.geometry?.dispose()
        ;(mesh.material as THREE.Material)?.dispose?.()
      })
    for (const map of this.#textures) map.dispose()
  }
}
