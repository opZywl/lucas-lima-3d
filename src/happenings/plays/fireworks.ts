import { Mesh, Quaternion, Vector3 } from 'three/webgpu'
import places from '@shared/happenings.json'
import type { BiomeId } from '../../types'
import type { Crowd } from '../crowd'
import { Spring } from '../ease'
import type { Mark } from '../marks'
import { Play, type Verdict } from '../play'
import { FACING, Score, shell, volley, type ShellName } from '../rules/shells'
import { STARLIT } from '../skies'
import { Sparks } from '../sparks'
import { Spell } from '../spell'
import { GOLD, PARTY, WHITE, tones, type Tone } from '../tones'

const ROCKETS = 10
const HALF = [1.12, 0.62, 0.74] as const
const MASS = 240
const POSE = 7
const RAM = 2
const COOL = 1.1
const ROAM = 6.5
const WAIT = 0.7
const POP = 9
const LEAP = 14
const AIR = 0.5
const UP = new Vector3(0, 1, 0)
const ROOM = { low: 320, medium: 620, high: 900, ultra: 1200 }
const GRAINS = { low: 26, medium: 44, high: 60, ultra: 72 }
const PAIRS: Tone[][] = [tones('#ff4f7d', '#ffd6e4'), tones('#ffc93c', '#fff3c4'), tones('#46e8a6', '#d6ffee'), tones('#46b8ff', '#d8f1ff'), tones('#c07bff', '#f0deff'), tones('#ff8a3d', '#ffe0b8')]

interface Rocket {
  live: boolean
  age: number
  wait: number
  from: Vector3
  to: Vector3
  bend: Vector3
  name: ShellName
  colors: Tone[]
  size: number
}

export default class Fireworks extends Play {
  #sparks!: Sparks
  #box!: Mesh
  #fleet!: Crowd
  #sky!: Spell
  #index = -1
  #rockets: Rocket[] = Array.from({ length: ROCKETS }, () => ({ live: false, age: 0, wait: 1, from: new Vector3(), to: new Vector3(), bend: new Vector3(), name: 'globe', colors: [], size: 1 }))
  #score = new Score()
  #give = new Spring(1, 300, 10)
  #cool = 0
  #fast = 0
  #stray = 0
  #home = new Vector3()
  #queue: { name: ShellName; wait: number }[] = []
  #mark: Mark | null = null
  #ending = 0
  #spot = new Vector3()
  #last = new Vector3()
  #lean = new Vector3()
  #q = new Quaternion()
  #gun = 0

  async build() {
    const { kit, group } = this
    await kit.models.load()
    const { tier } = kit.ctx.quality
    this.#sparks = new Sparks(ROOM[tier])
    this.#box = new Mesh(kit.models.get('launcher'), kit.models.paint)
    this.#box.castShadow = this.#box.receiveShadow = true
    this.#fleet = kit.cast('rocket', ROCKETS, {})
    group.add(this.#sparks.mesh, this.#box, this.#fleet.mesh)
    this.#sky = new Spell(kit.world.engine.sky, STARLIT)
    const { physics } = kit.world
    ;[this.#index] = physics.addDynamics([{ id: 'happening launcher', shape: 'box', half: HALF, at: [0, 900, 0], mass: MASS, impact: 'wood', friction: 0.8, damping: 0.4, sleeping: true }])
    this.#body.setEnabled(false)
    await Promise.all([kit.enter(group), kit.bits.prepare(['ball*', 'star*', 'ball', 'paper'])])
    group.visible = false
  }

  get #body() {
    return this.kit.world.physics.dynamics.bodies[this.#index]
  }

  open() {
    const { kit } = this
    const spots = (places.boxes as unknown as Partial<Record<BiomeId, number[][]>>)[this.biome]
    if (!spots) return false
    const [x, y, z] = [...spots].sort((a, b) => kit.away(a[0], a[2]) - kit.away(b[0], b[2])).find((spot) => kit.away(spot[0], spot[2]) > 6) ?? spots[0]
    if (kit.away(x, z) > 190) return false
    const { body } = { body: this.#body }
    const still = { x: 0, y: 0, z: 0 }
    body.setEnabled(true)
    body.setTranslation({ x, y: y + HALF[1] + 5, z }, true)
    body.setRotation({ x: 0, y: 0.13, z: 0, w: 0.99 }, true)
    body.setLinvel(still, true)
    body.setAngvel(still, true)
    this.#score = new Score()
    this.#queue = []
    this.#cool = this.#fast = this.#ending = this.#stray = 0
    this.#home.set(x, y, z)
    this.#give.value = 1
    for (const rocket of this.#rockets) rocket.live = false
    this.#fleet.clear()
    this.place = { x, y, z }
    this.#mark = kit.marks.take()
    this.#mark?.set({ x, y, z, radius: 3, color: PARTY[1], arrow: 3.4, beam: 24 })
    this.#sky.goal = 1
    this.group.visible = true
    return true
  }

  soon(dt: number) {
    this.#move(dt)
  }

  #kick(x: number, y: number, z: number) {
    this.kit.world.physics.kick(this.#index, x * MASS, y * MASS, z * MASS)
  }

  #comeBack(dt: number) {
    const x = this.#home.x - this.#spot.x
    const z = this.#home.z - this.#spot.z
    const far = Math.hypot(x, z)
    const { kit } = this
    const alone = far > ROAM && kit.gap(this.#spot.x, this.#spot.y, this.#spot.z) > 2.6
    this.#stray = alone ? this.#stray + dt : 0
    if (this.#stray < WAIT) return
    this.#stray = 0
    const pace = Math.min(far, 6) / AIR / far
    this.#kick(x * pace, LEAP, z * pace)
    this.#give.speed -= 5
    kit.bits.toss({ shape: 'ball', count: 5, x: this.#spot.x, y: this.place!.y + 0.2, z: this.#spot.z, colors: [WHITE], out: 3, up: 1.2, size: 0.7, life: 0.5, gravity: -0.6, drag: 3 })
    kit.voice.say('whoosh', { position: this.#spot, rate: 1.5, near: 16 })
  }

  #move(dt: number) {
    const { kit } = this
    this.#sky.step(dt)
    this.#cool -= dt
    this.#fast = Math.max(kit.pace, this.#fast * Math.exp(-6 * dt))
    const { pose } = kit.world.physics.dynamics
    const s = this.#index * POSE
    this.#spot.set(pose[s], pose[s + 1], pose[s + 2])
    this.#q.set(pose[s + 3], pose[s + 4], pose[s + 5], pose[s + 6])
    const size = this.#give.step(dt)
    this.#lean.set(0, -HALF[1], 0).applyQuaternion(this.#q)
    this.#box.position.copy(this.#spot).add(this.#lean)
    this.#box.quaternion.copy(this.#q)
    this.#box.scale.set(2 - size, size, 2 - size)
    Object.assign(this.place!, { x: this.#spot.x, y: this.#spot.y - HALF[1], z: this.#spot.z })
    this.#mark?.set({ ...this.place! })
    for (let i = this.#queue.length - 1; i >= 0; i--) {
      const next = this.#queue[i]
      next.wait -= dt
      if (next.wait > 0) continue
      this.#queue.splice(i, 1)
      this.#launch(next.name)
    }
    this.#fleetStep(dt)
    this.#sparks.step(dt)
  }

  #launch(name: ShellName, size = 1) {
    const rocket = this.#rockets.find(({ live }) => !live)
    if (!rocket) return
    const { kit } = this
    const { camera } = kit.ctx
    const tube = (this.#gun++ % 5) - 2
    this.#lean.set(tube * 0.42, 1.1, 0).applyQuaternion(this.#q)
    rocket.live = true
    rocket.age = 0
    rocket.wait = 0.72 + Math.random() * 0.22
    rocket.name = name
    rocket.size = size
    rocket.colors = PAIRS[Math.floor(Math.random() * PAIRS.length)]
    rocket.from.copy(this.#spot).add(this.#lean)
    const far = 58 + Math.random() * 12
    rocket.to.set((Math.random() * 2 - 1) * 0.62, 0.34 + Math.random() * 0.34, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(far).add(camera.position)
    rocket.to.y = Math.max(rocket.to.y, this.place!.y + 13 + Math.random() * 5)
    rocket.bend.set((Math.random() - 0.5) * 6, 9, (Math.random() - 0.5) * 6)
    this.#give.speed -= 2.4
    kit.bits.toss({ shape: 'ball', count: 3, x: rocket.from.x, y: rocket.from.y, z: rocket.from.z, colors: [WHITE], out: 1.6, up: 2.4, size: 0.6, life: 0.5, gravity: -1, drag: 2 })
    kit.voice.say('whoosh', { position: rocket.from, rate: 1.5 + Math.random() * 0.4, volume: 0.7, near: 16 })
  }

  #along({ from, to, bend }: Rocket, k: number, out: Vector3) {
    const run = 1 - (1 - k) ** 1.6
    const arc = Math.sin(run * Math.PI)
    return out.copy(from).lerp(to, run).addScaledVector(bend, arc * 0.6)
  }

  #fleetStep(dt: number) {
    const { kit } = this
    this.#rockets.forEach((rocket, i) => {
      if (!rocket.live) return this.#fleet.hide(i)
      rocket.age += dt
      const k = rocket.age / rocket.wait
      if (k >= 1) {
        rocket.live = false
        this.#fleet.hide(i)
        return this.#burst(rocket)
      }
      const at = this.#along(rocket, k, this.#lean)
      const before = this.#along(rocket, Math.max(0, k - 0.03), this.#last)
      const way = before.subVectors(at, before).normalize()
      const q = this.#q.setFromUnitVectors(UP, way)
      this.#fleet.pose(i, at.x, at.y, at.z, q, 1.5)
      kit.bits.toss({ shape: 'ball*', count: 1, x: at.x - way.x * 0.8, y: at.y - way.y * 0.8, z: at.z - way.z * 0.8, colors: GOLD, out: 0.8, up: 0.2, size: 0.42, life: 0.42, gravity: 2, spread: 0.2 })
    })
    this.#fleet.commit()
  }

  #burst({ to, name, colors, size }: Rocket) {
    const { kit } = this
    const { tier } = kit.ctx.quality
    const many = Math.round(GRAINS[tier] * (kit.calm ? 0.5 : 1) * (name === 'braces' ? 1.25 : 1))
    const flat = FACING.has(name)
    const facing = flat ? this.#q.copy(kit.ctx.camera.quaternion) : undefined
    const reach = (flat ? 9.4 : 10.5) * size
    this.#sparks.burst(to.x, to.y, to.z, shell(name, many), { reach, life: name === 'willow' ? 2.5 : 1.9, size: flat ? 0.92 : 0.86, colors: flat ? [colors[0]] : colors, facing, loose: flat ? 0.02 : 0.3 })
    this.#sparks.burst(to.x, to.y, to.z, shell('globe', 10), { reach: reach * 0.32, life: 0.8, size: 1.1, colors: [WHITE], loose: 0.4 })
    kit.voice.say('burst', { position: to, rate: 0.85 + Math.random() * 0.4, near: 60 })
    if (name === 'willow' || Math.random() < 0.3) kit.voice.say('crackle', { position: to, near: 50, rate: 0.8 + Math.random() * 0.5 })
  }

  step(dt: number): Verdict | null {
    this.#move(dt)
    this.#comeBack(dt)
    const heads = this.#score.step(dt)
    if (heads) for (const name of heads) this.#launch(name)
    const { kit } = this
    const { x, y, z } = this.#spot
    if (this.#cool > 0 || this.#fast < RAM || kit.gap(x, y, z) > 1.35) return null
    this.#cool = COOL
    const { flow } = kit
    const back = new Vector3().subVectors(this.#home, this.#spot).setY(0).multiplyScalar(1.4).clampLength(0, 9)
    this.#kick(flow.x * 0.12 + back.x, POP, flow.z * 0.12 + back.z)
    volley(this.done + 1).forEach((name, i) => this.#queue.push({ name, wait: 0.05 + i * 0.16 }))
    this.#give.speed -= 5
    kit.bits.toss({ shape: 'star*', count: 9, x, y: y + 0.8, z, colors: GOLD, out: 6, up: 6, size: 0.5, life: 0.7, gravity: 9 })
    kit.voice.say('smash', { position: { x, y, z }, near: 16 })
    kit.shake(0.2)
    return this.count()
  }

  peek() {
    return this.place ? [this.place] : []
  }

  leave(verdict: Verdict | null) {
    this.#mark?.free()
    this.#mark = null
    this.#ending = verdict === 'won' ? 5.6 : 1.6
    if (verdict !== 'won') return
    const finale: ShellName[] = ['globe', 'ring', 'heart', 'globe', 'star', 'willow', 'braces', 'globe', 'smile', 'willow', 'globe', 'heart']
    finale.forEach((name, i) => this.#queue.push({ name, wait: 0.35 + i * 0.27 }))
  }

  fade(dt: number) {
    this.#ending -= dt
    if (this.#ending < 1.5) this.#sky.goal = 0
    this.#move(dt)
    return this.#ending <= 0 && this.#sky.weight === 0 && !this.#sparks.live
  }

  shut() {
    this.#mark?.free()
    this.#mark = null
    this.#sky.drop()
    if (this.#index >= 0) this.#body.setEnabled(false)
    super.shut()
  }
}
