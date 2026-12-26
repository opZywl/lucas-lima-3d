import { Quaternion, Vector3 } from 'three/webgpu'
import { painted } from '../../core/paint'
import { tempo } from '../../core/tempo'
import type { BiomeId } from '../../types'
import { Crowd } from '../crowd'
import { clamp, damp } from '../ease'
import { Funnel, TALL } from '../funnel'
import type { Mark } from '../marks'
import { blankStep, closestLane, stretch, type Path } from '../path'
import { Play, type Verdict } from '../play'
import { FAR, GRAB, Stroll, Twister, bendX, bendZ, girth, pull, sideways } from '../rules/twister'
import { shapeOf } from '../shapes'
import { WINDY } from '../skies'
import { Spell } from '../spell'
import { WHITE, tone, tones, type Tone } from '../tones'

const JUNK = 18
const THINGS = 3
const ORBIT = 3.3
const RISE = 8.2
const POSE = 7
const DUSTY: Partial<Record<BiomeId, Tone[]>> = { praia: tones('#ffe7b0', '#ffd68a', '#fff3d6'), serra: tones('#f0c79a', '#ffe0bd', '#d9a878') }
const WRAP: Partial<Record<BiomeId, [Tone, Tone, Tone]>> = {
  praia: [tone('#e0a35a'), tone('#ffcf80'), tone('#fff0c4')],
  serra: [tone('#8f6fd0'), tone('#c3a6f2'), tone('#fff0e0')]
}
const STUFF = tones('#c98a5a', '#8fcf6a', '#ffd27a', '#a895e0')

export default class Tornado extends Play {
  #funnel!: Funnel
  #junk!: Crowd
  #boxes!: Crowd
  #odd: Partial<Record<BiomeId, Crowd>> = {}
  #sky!: Spell
  #road!: Path
  #walk!: Stroll
  #twist = new Twister()
  #step = blankStep()
  #off = 0
  #x = 0
  #y = 0
  #z = 0
  #turn = 0
  #goal = 0
  #dust = 0
  #howl = 0
  #tick = 0
  #shade: Mark | null = null
  #q = new Quaternion()
  #axis = new Vector3()

  async build() {
    const { kit, group } = this
    await kit.models.load()
    this.#funnel = new Funnel()
    this.#junk = new Crowd('junk', shapeOf('chunk'), painted({ rough: 0.8 }), JUNK, { tinted: true, shadow: true })
    this.#boxes = kit.cast('crate', THINGS)
    this.#odd.serra = kit.cast('sheep', THINGS)
    this.#odd.praia = kit.cast('buoy', THINGS)
    group.add(this.#funnel.mesh, this.#junk.mesh, this.#boxes.mesh, this.#odd.serra.mesh, this.#odd.praia.mesh)
    for (let i = 0; i < JUNK; i++) this.#junk.tint(i, ...STUFF[i % STUFF.length])
    this.#sky = new Spell(kit.world.engine.sky, WINDY)
    await Promise.all([kit.enter(group), kit.bits.prepare(['ball', 'chunk', 'star*'])])
    group.visible = false
  }

  open() {
    const { kit } = this
    const { position, forward } = kit.car
    const near = closestLane(kit.lanes, position.x, position.z)
    if (!near || near.gap > 110) return false
    const run = stretch(near.lane.path, near.at, forward.x, forward.z, 34, 150)
    if (!run) return false
    this.#road = run
    this.#walk = new Stroll(run.length, 0)
    this.#twist = new Twister()
    this.#off = this.#dust = this.#howl = 0
    this.#goal = 0.55
    this.#funnel.grow.value = 0
    this.#funnel.paint(...(WRAP[this.biome] ?? WRAP.serra!))
    this.#stand()
    this.place = { x: this.#x, y: this.#y, z: this.#z }
    this.#shade = kit.marks.take()
    this.#sky.goal = 1
    this.group.visible = true
    for (const [biome, crowd] of Object.entries(this.#odd)) crowd.mesh.visible = biome === (this.biome === 'praia' ? 'praia' : 'serra')
    return true
  }

  #stand() {
    const step = this.#road.sample(this.#walk.at, this.#step)
    this.#x = step.x - step.dz * this.#off
    this.#z = step.z + step.dx * this.#off
    this.#y = this.kit.ctx.ground.height(this.#x, this.#z)
    this.#funnel.mesh.position.set(this.#x, this.#y, this.#z)
    if (this.place) Object.assign(this.place, { x: this.#x, y: this.#y, z: this.#z })
  }

  soon(dt: number) {
    this.#move(dt, false)
  }

  go() {
    this.#goal = 1
  }

  #move(dt: number, hunting: boolean) {
    const { kit } = this
    const { position } = kit.car
    const { grow, time, mesh } = this.#funnel
    time.value += dt
    grow.value = damp(grow.value, this.#goal, 1.5, dt)
    mesh.visible = grow.value > 0.015
    this.#sky.step(dt)
    const resting = this.#twist.grip === 'rest'
    const near = this.#road.nearest(position.x, position.z)
    const away = kit.away(this.#x, this.#z)
    if (hunting && this.#twist.grip !== 'held') {
      this.#walk.step(dt, resting ? 5 : away > 26 ? 5.2 : 3.4, resting || near.gap > 60 ? null : near.at)
      const step = this.#road.sample(this.#walk.at, this.#step)
      const side = (position.x - step.x) * -step.dz + (position.z - step.z) * step.dx
      this.#off = damp(this.#off, resting ? 0 : clamp(side, -9, 9), 0.55, dt)
    }
    this.#stand()
    this.#fly(grow.value, time.value)
    this.#stir(dt, grow.value)
    this.#shade?.set({ x: this.#x, y: this.#y, z: this.#z, kind: 'shade', radius: 1 + 5.5 * grow.value, color: tone('#3a2a78'), alpha: 0.55 * grow.value })
  }

  #fly(size: number, time: number) {
    const q = this.#q
    const put = (crowd: Crowd, i: number, k: number, angle: number, out: number, scale: number) => {
      if (size < 0.25) return crowd.hide(i)
      const h = k * size
      const wide = girth(h) + out
      const x = this.#x + bendX(h, time) + Math.cos(angle) * wide
      const z = this.#z + bendZ(h, time) + Math.sin(angle) * wide
      q.setFromAxisAngle(this.#axis.set(Math.sin(i * 2.3), 0.6, Math.cos(i * 1.7)).normalize(), time * (2.4 + (i % 3)) + i)
      crowd.pose(i, x, this.#y + h * TALL + 0.8, z, q, scale * Math.min(1, size * 1.4))
    }
    for (let i = 0; i < JUNK; i++) {
      const k = 0.05 + 0.75 * ((i * 0.618 + 0.05 * Math.sin(time * 0.7 + i)) % 1)
      put(this.#junk, i, k, i * 2.4 + time * (4.4 - k * 2.4), 0.8 + (i % 4) * 0.35, 0.55 + (i % 3) * 0.28)
    }
    const odd = this.#odd[this.biome === 'praia' ? 'praia' : 'serra']!
    for (let i = 0; i < THINGS; i++) {
      put(this.#boxes, i, 0.2 + i * 0.17 + 0.05 * Math.sin(time + i), i * 2.1 + time * 2.9, 1.5, 0.95)
      put(odd, i, 0.13 + i * 0.2 + 0.06 * Math.sin(time * 0.8 + i * 2), i * 2.1 + 1 + time * 2.5, 1.9, 1.15)
    }
    for (const crowd of [this.#junk, this.#boxes, odd]) crowd.commit()
  }

  #stir(dt: number, size: number) {
    const { kit } = this
    this.#dust -= dt
    this.#howl -= dt
    if (this.#dust <= 0 && size > 0.1) {
      this.#dust = 0.055
      const angle = this.#funnel.time.value * 5
      const colors = DUSTY[this.biome] ?? DUSTY.serra!
      kit.bits.toss({ shape: 'ball', count: 1, x: this.#x + Math.cos(angle) * 1.8 * size, y: this.#y + 0.4, z: this.#z + Math.sin(angle) * 1.8 * size, colors, out: 1, vx: Math.cos(angle + 0.9) * 5, vz: Math.sin(angle + 0.9) * 5, up: 1.6, size: 1.35 * size, life: 0.85, gravity: -0.5, drag: 2.2, spread: 0.5 })
    }
    if (this.#howl <= 0) {
      this.#howl = 0.42
      kit.voice.say('whoosh', { position: { x: this.#x, y: this.#y + 4, z: this.#z }, rate: 0.55 + Math.random() * 0.25, volume: 0.9 * size, near: 18 })
    }
  }

  #drag(dt: number) {
    if (++this.#tick % 4) return
    const { dynamics } = this.kit.world.physics
    const { ground } = this.kit.ctx
    const push = { x: 0, y: 0, z: 0 }
    const share = Math.min(0.12, dt * 4)
    for (let i = 0; i < dynamics.count; i++) {
      const s = i * POSE
      const dx = this.#x - dynamics.pose[s]
      const dz = this.#z - dynamics.pose[s + 2]
      const away = Math.hypot(dx, dz)
      if (away > 10 || away < 0.1) continue
      const y = dynamics.pose[s + 1]
      if (Math.abs(y - this.#y) > 16) continue
      const high = y - ground.height(dynamics.pose[s], dynamics.pose[s + 2])
      const mass = dynamics.masses[i]
      if (mass > 700) continue
      const near = (1 - away / 10) * share * mass
      const inward = high > 7 ? -20 : 26
      push.x = ((dx / away) * inward - (dz / away) * 34) * near
      push.z = ((dz / away) * inward + (dx / away) * 34) * near
      push.y = (high > 7 ? 4 : 46) * near
      dynamics.kick(i, push)
    }
  }

  step(dt: number): Verdict | null {
    this.#move(dt, true)
    this.#drag(dt)
    const { kit } = this
    const { position } = kit.car
    const away = kit.away(this.#x, this.#z)
    const high = Math.abs(position.y - this.#y) < 6
    const news = this.#twist.step(dt, high && !kit.world.vehicle.wrecked ? away : 99)
    if (news === 'caught') {
      this.#turn = Math.atan2(position.z - this.#z, position.x - this.#x)
      kit.voice.say('whoosh', { rate: 1.3, volume: 1.4 })
      kit.shake(0.3)
    }
    if (this.#twist.grip === 'held') this.#carry(dt)
    else if (this.#twist.grip === 'free' && away < FAR && away > GRAB && high) this.#tug(dt, away)
    if (away < 24) kit.shake(0.012 * (1 - away / 24))
    if (news === 'thrown') return this.#throw()
    return null
  }

  #tug(dt: number, away: number) {
    const { kit } = this
    const { position } = kit.car
    const angle = Math.atan2(this.#z - position.z, this.#x - position.x) + sideways(away)
    const strong = pull(away) ** 2 * 10 * dt
    kit.nudge(Math.cos(angle) * strong, strong * 0.25, Math.sin(angle) * strong)
  }

  #carry(dt: number) {
    const { kit } = this
    const { position } = kit.car
    const { lift } = this.#twist
    this.#turn += (3.6 + lift * 1.6) * dt
    const h = (lift * RISE) / TALL
    const time = this.#funnel.time.value
    const wide = ORBIT + lift * 0.8
    const x = this.#x + bendX(h, time) + Math.cos(this.#turn) * wide
    const z = this.#z + bendZ(h, time) + Math.sin(this.#turn) * wide
    const y = this.#y + 0.7 + lift * RISE
    const hold = (value: number) => clamp(value * 6, -17, 17)
    kit.fling(hold(x - position.x), hold(y - position.y), hold(z - position.z), 5.2)
  }

  #throw(): Verdict | null {
    const { kit } = this
    const { position } = kit.car
    let best = this.#turn + Math.PI / 2
    for (let i = 0; i < 9; i++) {
      const angle = this.#turn + Math.PI / 2 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.5
      const y = kit.free(position.x + Math.cos(angle) * 15, position.z + Math.sin(angle) * 15, 2.4, 14)
      if (Number.isNaN(y)) continue
      best = angle
      break
    }
    kit.fling(Math.cos(best) * 8.5, 6.5, Math.sin(best) * 8.5, 2.6)
    if (!kit.calm) tempo.slow(0.3, 0.7)
    kit.voice.say('star', { rate: 0.9 + this.done * 0.12 })
    kit.bits.toss({ shape: 'star*', count: 12, x: position.x, y: position.y + 1, z: position.z, colors: [WHITE, tone('#ffd447')], out: 6, up: 5, size: 0.55, life: 0.9, gravity: 7, drag: 1.2 })
    return this.count()
  }

  peek() {
    return [{ x: this.#x, y: this.#y, z: this.#z }]
  }

  leave() {
    this.#goal = 0
    this.#sky.goal = 0
  }

  fade(dt: number) {
    this.#move(dt, false)
    const done = this.#funnel.grow.value < 0.02
    if (done) {
      this.#shade?.free()
      this.#shade = null
    }
    return done && this.#sky.weight === 0
  }

  shut() {
    this.#shade?.free()
    this.#shade = null
    this.#sky.drop()
    super.shut()
  }
}
