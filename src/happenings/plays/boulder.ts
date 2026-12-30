import { interleavedGradientNoise, positionView, screenCoordinate, smoothstep } from 'three/tsl'
import { Mesh, Quaternion, Vector3 } from 'three/webgpu'
import { painted } from '../../core/paint'
import { tempo } from '../../core/tempo'
import { clamp, damp, elastic, smooth } from '../ease'
import type { Mark } from '../marks'
import { blankStep, type Path } from '../path'
import { Play, type Verdict } from '../play'
import { Chase } from '../rules/chase'
import { PARTY, SNOW, WHITE, tones } from '../tones'

const RADIUS = 2.5
const RUN = 235
const LEAD = 26
const TURN = 2.6
const FALL = 0.95
const START = 26
const THIN = 3.2
const THICK = 9
const SIDE = new Vector3()
const ROCK = tones('#a493dc', '#b9aaea', '#7ccf5a')

function sheer() {
  const skin: any = painted({ tinted: true, shaded: true, rough: 0.6 })
  skin.maskNode = (interleavedGradientNoise as any)(screenCoordinate.xy).lessThan((smoothstep as any)(THIN, THICK, (positionView as any).length()))
  return skin
}

export default class Boulder extends Play {
  #ball!: Mesh
  #gate!: Mesh
  #road!: Path
  #chase!: Chase
  #step = blankStep()
  #from = 0
  #off = 0
  #age = 0
  #live = false
  #whole = false
  #gone = 0
  #dust = 0
  #push = 0
  #hum = 0
  #mark: Mark | null = null
  #shade: Mark | null = null
  #roll = new Quaternion()
  #y = 0
  #shut = 0
  #grow = 0
  #end = { x: 0, y: 0, z: 0 }

  async build() {
    const { kit, group } = this
    await kit.models.load()
    const part = (name: string) => {
      const mesh = new Mesh(kit.models.get(name), kit.models.paint)
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
      return mesh
    }
    this.#ball = part('boulder')
    this.#ball.material = sheer()
    this.#gate = part('finish')
    await Promise.all([kit.enter(group), kit.bits.prepare(['ball', 'chunk', 'star*', 'paper'])])
    group.visible = false
  }

  open() {
    const { kit } = this
    const run = kit.road(6, RUN, 125, 75)
    if (!run) return false
    this.#road = run
    this.#ball.geometry = kit.models.get(this.biome === 'natal' ? 'snowball' : 'boulder')
    this.#ball.visible = false
    this.#age = this.#off = this.#gone = this.#dust = this.#push = this.#hum = this.#shut = this.#grow = 0
    this.#live = false
    this.#whole = true
    this.#roll.identity()
    const goal = run.length - 6
    this.#chase = new Chase(-99, goal)
    const step = run.sample(goal, this.#step)
    const y = kit.ctx.ground.height(step.x, step.z)
    this.#gate.position.set(step.x, Math.max(y, step.y - 1), step.z)
    this.#gate.rotation.y = Math.atan2(-step.dx, -step.dz)
    this.#end = { x: step.x, y, z: step.z }
    const start = run.sample(START, this.#step)
    this.place = { x: start.x, y: kit.ctx.ground.height(start.x, start.z), z: start.z }
    this.#mark = kit.marks.take()
    this.#mark?.set({ ...this.place, radius: 3.6, alpha: 0.9, color: PARTY[1], arrow: 4.4, beam: 34 })
    this.group.visible = true
    return true
  }

  soon(dt: number) {
    this.#flag(dt)
  }

  #flag(dt: number) {
    this.#grow = clamp(this.#grow + dt / 0.9)
    const size = elastic(this.#grow) * (1 - smooth(this.#shut / 0.5))
    this.#gate.visible = size > 0.01
    this.#gate.scale.set(Math.max(size, 0.001), Math.max(0.001, size), Math.max(size, 0.001))
  }

  go() {
    const { kit } = this
    const { position, forward } = kit.car
    const at = this.#road.nearest(position.x, position.z).at
    const { dx, dz } = this.#road.sample(at, this.#step)
    this.#from = Math.min(at - LEAD * 0.86, this.#chase.goal - 110)
    this.#chase = new Chase(this.#from, this.#chase.goal, forward.x * dx + forward.z * dz < 0.3 ? TURN : 0)
    this.#age = 0
    this.place = this.#end
    this.#mark?.set({ ...this.#end, radius: 0.01, alpha: 0.9, arrow: 7.4, beam: 40 })
    this.#shade = kit.marks.take()
    kit.voice.say('whoosh', { rate: 0.6, volume: 1.2 })
  }

  step(dt: number): Verdict | null {
    const { kit } = this
    this.#flag(dt)
    this.#age += dt
    const { position } = kit.car
    const near = this.#road.nearest(position.x, position.z)
    const step = this.#road.sample(near.at, this.#step)
    const side = (position.x - step.x) * -step.dz + (position.z - step.z) * step.dx
    if (!this.#live) {
      const k = clamp(this.#age / FALL)
      this.#place(this.#from, (1 - k * k) * 34, dt)
      this.#shade?.set({ alpha: 0.75 * k, radius: 0.8 + k * 2 })
      if (k < 1) return null
      this.#live = true
      kit.shake(0.55, this.#ball.position.x, this.#ball.position.z)
      kit.voice.say('thud', { position: this.#ball.position, near: 30, rate: 0.7 })
      kit.wave(this.#ball.position.x, this.#y, this.#ball.position.z, 11, WHITE)
      this.#puff(12, 7)
      return null
    }
    const chase = this.#chase
    const before = chase.at + chase.sway
    const news = chase.step(dt, near.at, side - this.#off)
    const now = chase.at + chase.sway
    this.#off = damp(this.#off, clamp(side, -4, 4), 0.7, dt)
    const hop = Math.abs(Math.sin(chase.turned * 0.26)) * Math.min(0.7, chase.speed * 0.05)
    this.#place(now, hop, dt, now - before)
    this.#crush(dt)
    const away = kit.away(this.#ball.position.x, this.#ball.position.z)
    if (away < 26) kit.shake(0.02 * (1 - away / 26))
    if (chase.at > chase.goal && near.at < chase.goal - 2) {
      this.#break()
      return 'lost'
    }
    if (news === 'caught') return this.#caught()
    if (news === 'safe') {
      if (!kit.calm) tempo.slow(0.35, 0.6)
      return this.count()
    }
    return null
  }

  #place(at: number, high: number, _dt: number, run = 0) {
    const { ground } = this.kit.ctx
    const step = this.#road.sample(at, this.#step)
    const x = step.x - step.dz * this.#off
    const z = step.z + step.dx * this.#off
    this.#y = Math.max(ground.height(x, z), step.y - 0.4)
    this.#ball.visible = this.#whole
    this.#ball.position.set(x, this.#y + RADIUS * 0.96 + high, z)
    if (run) {
      SIDE.set(step.dz, 0, -step.dx)
      this.#ball.quaternion.setFromAxisAngle(SIDE, run / RADIUS).multiply(this.#roll)
      this.#roll.copy(this.#ball.quaternion)
    }
    const fall = high > 3 ? 1.12 : 1 + Math.sin(high * 3) * 0.03
    this.#ball.scale.setScalar(RADIUS * fall)
    this.#shade?.set({ x, y: this.#y, z, kind: 'shade', radius: 3, color: [0.05, 0.02, 0.2], alpha: 0.6 })
  }

  #puff(count: number, out: number) {
    const colors = this.biome === 'natal' ? SNOW : [WHITE, ...ROCK.slice(0, 2)]
    const { x, z } = this.#ball.position
    this.kit.bits.toss({ shape: 'ball', count, x, y: this.#y + 0.4, z, colors, out, up: 1.6, size: 1.5, life: 0.8, gravity: -0.6, drag: 3, spread: 1.8 })
  }

  #crush(dt: number) {
    const { kit } = this
    const { x, z } = this.#ball.position
    this.#dust -= dt
    this.#push -= dt
    this.#hum -= dt
    if (this.#dust <= 0) {
      this.#dust = 0.09
      if (this.#ball.position.distanceTo(kit.ctx.camera.position) > THICK) this.#puff(1, 2.4)
    }
    if (this.#push <= 0) {
      this.#push = 0.12
      kit.world.physics.dynamics.blast({ x, y: this.#y + 0.4, z }, 3.8, 6)
    }
    if (this.#hum <= 0) {
      this.#hum = 0.3
      kit.voice.say('roll', { position: this.#ball.position, near: 24, rate: 0.7 + this.#chase.speed * 0.03 })
    }
  }

  #caught(): Verdict {
    const { kit } = this
    const step = this.#road.sample(this.#chase.at, this.#step)
    kit.fling(step.dx * 9.5, 7, step.dz * 9.5, 3.6)
    kit.shake(0.6)
    kit.voice.say('smash')
    kit.voice.say('thud', { rate: 0.8 })
    const { position } = kit.car
    kit.bits.toss({ shape: 'star*', count: 14, x: position.x, y: position.y + 1.6, z: position.z, colors: [WHITE, PARTY[1]], out: 7, up: 7, size: 0.6, life: 1, gravity: 9 })
    if (!kit.calm) tempo.slow(0.3, 0.7)
    return 'lost'
  }

  #break() {
    if (!this.#whole) return
    const { kit } = this
    const { x, y, z } = this.#ball.position
    this.#whole = false
    this.#ball.visible = false
    this.#shade?.free()
    this.#shade = null
    const natal = this.biome === 'natal'
    kit.bits.toss({ shape: natal ? 'ball' : 'chunk', count: 26, x, y, z, colors: natal ? SNOW : ROCK, out: 7, up: 9, size: 1.15, life: 1.6, gravity: 15, drag: 0.5, spread: 1.8, bounce: 0.35 })
    this.#puff(14, 7)
    kit.voice.say('smash', { position: { x, y, z }, near: 26, rate: 0.7 })
    kit.voice.say('thud', { position: { x, y, z }, near: 26 })
    kit.shake(0.35, x, z)
    kit.wave(x, this.#y, z, 9, WHITE)
  }

  peek() {
    const { position } = this.kit.car
    const { at } = this.#road.nearest(position.x, position.z)
    const step = this.#road.sample(at + 13, blankStep())
    return [{ x: step.x, y: step.y, z: step.z }]
  }

  leave() {
    this.#mark?.free()
    this.#mark = null
  }

  fade(dt: number) {
    this.#gone += dt
    if (this.#whole && this.#live) {
      const chase = this.#chase
      const goal = chase.goal + 1
      const before = chase.at
      chase.at = Math.min(goal, chase.at + Math.max(chase.speed, 9) * dt)
      const hop = Math.abs(Math.sin(chase.at * 0.26)) * 0.5
      this.#place(chase.at, hop, dt, chase.at - before)
      this.#crush(dt)
      if (chase.at >= goal || this.#gone > 3.2) this.#break()
    } else if (this.#whole) this.#break()
    if (!this.#whole) this.#shut += dt
    this.#flag(dt)
    return !this.#whole && this.#shut > 1.4
  }

  shut() {
    this.#mark?.free()
    this.#shade?.free()
    this.#mark = this.#shade = null
    super.shut()
  }
}
