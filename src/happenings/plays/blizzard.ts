import { AdditiveBlending, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu'
import { length, uv, varyingProperty, vec4 } from 'three/tsl'
import places from '@shared/happenings.json'
import { Crowd } from '../crowd'
import { clamp, damp, elastic, smooth } from '../ease'
import { Downpour } from '../downpour'
import type { Mark } from '../marks'
import { Play, type Verdict } from '../play'
import type { Spot3 } from '../reach'
import { rung } from '../rules/slalom'
import { trail } from '../rules/trail'
import { WHITEOUT } from '../skies'
import { Spell } from '../spell'
import { GOLD, SNOW, WHITE, tone } from '../tones'
import { semitone } from '../voice'

const FLAKES = { low: 130, medium: 240, high: 380, ultra: 520 }
const NEAR = 3.7
const STEP = 21
const EASY = 20
const LAMP = { x: 0.95 * 1.25, y: 2.62 * 1.25 }
const SIZE = 1.25
const AMBER = tone('#ffb43c')
const DONE = tone('#7dffb0')

export default class Blizzard extends Play {
  #snow!: Downpour
  #posts!: Crowd
  #lamps!: Crowd
  #halos!: Crowd
  #sky!: Spell
  #way: Spot3[] = []
  #yaw = new Float32Array(16)
  #born = new Float32Array(16)
  #lit = new Float32Array(16)
  #mark: Mark | null = null
  #blow = 0
  #time = 0
  #gust = 0
  #howl = 0
  #gone = 0

  async build() {
    const { kit, group } = this
    await kit.models.load()
    const { goal } = this.entry
    this.#snow = new Downpour('snow', FLAKES[kit.ctx.quality.tier], SNOW[0], SNOW[2])
    this.#posts = kit.cast('lantern', goal)
    const hot = new MeshBasicNodeMaterial({ fog: false })
    hot.colorNode = (varyingProperty as any)('vec3', 'vInstanceColor').mul(2.6)
    this.#lamps = new Crowd('lamps', kit.models.get('lamp'), hot, goal, { tinted: true })
    const glow = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, blending: AdditiveBlending })
    const away: any = length((uv() as any).sub(0.5)).mul(2)
    glow.colorNode = vec4((varyingProperty as any)('vec3', 'vInstanceColor').mul(away.oneMinus().max(0).pow(2.2)).mul(0.9), 1)
    this.#halos = new Crowd('halos', new PlaneGeometry(1, 1), glow, goal, { tinted: true, order: 5 })
    group.add(this.#snow.mesh, this.#posts.mesh, this.#lamps.mesh, this.#halos.mesh)
    this.#sky = new Spell(kit.world.engine.sky, WHITEOUT)
    this.#sky.rate = 0.8
    await Promise.all([kit.enter(group), kit.bits.prepare(['flake', 'star*', 'ball'])])
    group.visible = false
  }

  open() {
    const { kit } = this
    const home = places.home as unknown as Record<string, number[]>
    const spot = home[this.biome]
    if (!spot || kit.away(spot[0], spot[2]) > 210) return false
    const { position } = kit.car
    const { ground } = kit.ctx
    const settle = (x: number, z: number, from: { x: number; z: number }, tries: number) => {
      const y = kit.free(x, z, tries < EASY ? 2.6 : 1.5, 14)
      return tries < EASY && !kit.lane({ x: from.x, y: ground.height(from.x, from.z), z: from.z }, x, y, z) ? NaN : y
    }
    this.#way = trail(position, { x: spot[0], y: spot[1], z: spot[2] }, this.entry.goal, STEP, settle, Math.random)
    this.goal = this.#way.length
    if (this.goal < 5) return false
    this.#way.forEach((_, i) => (this.#yaw[i] = Math.random() * Math.PI * 2))
    this.#born.fill(0)
    this.#lit.fill(0)
    this.#time = this.#blow = this.#gust = this.#howl = this.#gone = 0
    for (const crowd of [this.#posts, this.#lamps, this.#halos]) crowd.clear()
    this.place = { ...this.#way[0] }
    this.#mark = kit.marks.take()
    this.#sky.goal = 1
    this.group.visible = true
    return true
  }

  soon(dt: number) {
    this.#weather(dt, 0.6)
    this.#draw(dt)
  }

  #weather(dt: number, wanted: number) {
    const { kit } = this
    this.#time += dt
    this.#sky.step(dt)
    this.#blow = damp(this.#blow, wanted, 0.8, dt)
    this.#gust = 0.6 + 0.4 * Math.sin(this.#time * 0.8) * Math.sin(this.#time * 0.37 + 1)
    this.#snow.step(dt, kit.ctx.camera, 9 * this.#gust + 3, -4.6, 5 * this.#gust, this.#blow)
    this.#howl -= dt
    if (this.#howl > 0 || this.#blow < 0.2) return
    this.#howl = 1.1 + Math.random() * 0.9
    kit.voice.say('whoosh', { rate: 0.42 + Math.random() * 0.14, volume: 0.8 * this.#gust })
  }

  step(dt: number): Verdict | null {
    this.#weather(dt, 1)
    const { kit } = this
    const { airborne } = kit.car
    if (!airborne && kit.pace > 1) kit.nudge(1.15 * this.#gust * dt, 0, 0.6 * this.#gust * dt)
    this.#draw(dt)
    const next = this.#way[this.done]
    if (!next || kit.away(next.x, next.z) > NEAR) return null
    this.#lit[this.done] = 1
    const y = next.y + 2.4
    kit.bits.toss({ shape: 'star*', count: 9, x: next.x, y, z: next.z, colors: [...GOLD, WHITE], out: 5, up: 4.5, size: 0.5, life: 0.9, gravity: 6, drag: 1.4 })
    kit.bits.toss({ shape: 'flake', count: 6, x: next.x, y, z: next.z, colors: SNOW, out: 4, up: 3, size: 0.6, life: 1.1, gravity: 2, drag: 1.5 })
    kit.wave(next.x, next.y, next.z, 6, AMBER)
    kit.voice.say('star', { rate: semitone(rung(this.done)) })
    const news = this.count()
    const after = this.#way[this.done]
    if (after) this.place = { ...after }
    return news
  }

  #draw(dt: number) {
    const { kit } = this
    const { camera } = kit.ctx
    const eye = camera.quaternion
    const current = this.#way[this.done]
    this.#way.forEach((spot, i) => {
      const shown = i <= this.done && this.#gone <= 0
      this.#born[i] = clamp(this.#born[i] + (shown ? dt / 0.9 : -dt / 0.5))
      const grow = shown ? elastic(this.#born[i]) : smooth(this.#born[i])
      if (grow <= 0.01) {
        for (const crowd of [this.#posts, this.#lamps, this.#halos]) crowd.hide(i)
        return
      }
      const yaw = this.#yaw[i]
      const swing = Math.sin(this.#time * 2.4 + i) * 0.03
      this.#posts.turn(i, spot.x, spot.y, spot.z, yaw + swing, SIZE * grow)
      this.#lamps.turn(i, spot.x, spot.y, spot.z, yaw + swing, SIZE * grow)
      const color = this.#lit[i] ? DONE : AMBER
      const beat = this.#lit[i] ? 0.8 : 1 + Math.sin(this.#time * 5) * 0.16
      this.#lamps.tint(i, ...color)
      this.#halos.tint(i, color[0] * beat, color[1] * beat, color[2] * beat)
      const x = spot.x + Math.cos(yaw) * LAMP.x * grow
      const z = spot.z - Math.sin(yaw) * LAMP.x * grow
      this.#halos.pose(i, x, spot.y + LAMP.y * grow, z, eye, (this.#lit[i] ? 3.4 : 8.5 * beat) * grow)
    })
    for (const crowd of [this.#posts, this.#lamps, this.#halos]) crowd.commit()
    if (this.#mark && current) this.#mark.set({ x: current.x, y: current.y, z: current.z, radius: NEAR - 0.4, color: AMBER, alpha: 0.9, fill: 0.01, arrow: 5.4, beam: 34 })
  }

  peek() {
    const next = this.#way[this.done]
    return next ? [next] : []
  }

  leave() {
    this.#mark?.free()
    this.#mark = null
    this.#sky.goal = 0
  }

  fade(dt: number) {
    if (this.#sky.weight < 0.25) this.#gone += dt
    this.#weather(dt, 0)
    this.#draw(dt)
    return this.#sky.weight === 0 && this.#gone > 0.8
  }

  shut() {
    this.#mark?.free()
    this.#mark = null
    this.#sky.drop()
    super.shut()
  }
}
