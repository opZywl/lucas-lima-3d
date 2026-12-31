import { ConeGeometry, MeshBasicNodeMaterial, Quaternion, Vector3 } from 'three/webgpu'
import { mix as blend, smoothstep, uv, varyingProperty, vec3, vec4 } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { painted } from '../../core/paint'
import type { BiomeId } from '../../types'
import { Crowd } from '../crowd'
import { clamp, elastic, smooth } from '../ease'
import type { Mark } from '../marks'
import { Play, type Verdict } from '../play'
import { Drizzle, blankFall, stepFall, type Fall } from '../rules/fall'
import { rung } from '../rules/slalom'
import { shapeOf } from '../shapes'
import { STARLIT } from '../skies'
import { Spell } from '../spell'
import { DUST, GOLD, WHITE, tone, type Tone } from '../tones'
import { semitone } from '../voice'

const ROOM = 14
const UP = new Vector3(0, 1, 0)
const STAR: Tone = tone('#ffcf3a')
const GROUND: Record<BiomeId, Tone> = { lucas: tone('#9a86d8'), natal: tone('#e8f2ff'), praia: tone('#ffd98f'), serra: tone('#cf9058'), mistico: tone('#7a9ad8') }

interface Star extends Fall {
  x: number
  y: number
  z: number
  from: Vector3
  mark: Mark | null
  crater: number
  spin: number
}

const crater = () => {
  const pieces = Array.from({ length: 10 }, (_, i) => {
    const angle = (i / 10) * Math.PI * 2
    const size = 0.75 + ((i * 7) % 5) * 0.09
    return shapeOf('chunk').clone().scale(size * 1.25, size * 0.8, size).rotateY(-angle).translate(Math.cos(angle) * 1.55, 0.08, Math.sin(angle) * 1.55)
  })
  return mergeGeometries(pieces)!
}

export default class Meteors extends Play {
  #stars: Star[] = Array.from({ length: ROOM }, () => ({ ...blankFall(), state: 'gone' as const, x: 0, y: 0, z: 0, from: new Vector3(), mark: null, crater: 99, spin: 0 }))
  #bodies!: Crowd
  #tails!: Crowd
  #craters!: Crowd
  #sky!: Spell
  #rain = new Drizzle(1.5, 0.9, 50)
  #age = 0
  #spot = new Vector3()
  #way = new Vector3()
  #turn = new Quaternion()

  async build() {
    const { kit, group } = this
    const skin = painted({ rough: 0.4 })
    skin.emissiveNode = (varyingProperty as any)('vec3', 'vInstanceColor').mul(0.85)
    this.#bodies = new Crowd('stars', shapeOf('star'), skin, ROOM, { tinted: true, shadow: true })
    const fire = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false })
    const along: any = uv().y
    fire.colorNode = vec4(blend(vec3(1.5, 0.35, 0.08), vec3(2.2, 1.5, 0.4), smoothstep(0.1, 0.75, along.oneMinus()) as any), smoothstep(0, 0.6, along.oneMinus()) as any)
    this.#tails = new Crowd('tails', new ConeGeometry(0.5, 1, 9, 3, true).translate(0, 0.5, 0), fire, ROOM * 2, { order: 4 })
    this.#craters = new Crowd('craters', crater(), painted({ rough: 0.9 }), ROOM, { tinted: true, shadow: true })
    group.add(this.#bodies.mesh, this.#tails.mesh, this.#craters.mesh)
    this.#sky = new Spell(kit.world.engine.sky, STARLIT)
    await Promise.all([kit.enter(group), kit.bits.prepare(['ball', 'chunk', 'star*', 'ball*'])])
    group.visible = false
  }

  open() {
    this.#age = 0
    this.#rain = new Drizzle(1.5, 0.9, 50)
    for (const star of this.#stars) this.#drop(star)
    this.#bodies.clear()
    this.#tails.clear()
    this.#craters.clear()
    this.#sky.goal = 1
    this.group.visible = true
    return true
  }

  #drop(star: Star) {
    star.state = 'gone'
    star.crater = 99
    star.mark?.free()
    star.mark = null
  }

  soon(dt: number) {
    this.#sky.step(dt)
  }

  #launch() {
    const star = this.#stars.find(({ state, crater: age }) => state === 'gone' && age > 12)
    if (!star || !this.kit.ahead(10, 30, 0.75, 1.7, this.#spot)) return
    const { x, y, z } = this.#spot
    Object.assign(star, { state: 'falling', age: 0, wait: 1.5 + Math.random() * 0.4, stay: 13, x, y, z, crater: 99, spin: Math.random() * 6 })
    const angle = Math.random() * Math.PI * 2
    star.from.set(x + Math.cos(angle) * 26, y + 58, z + Math.sin(angle) * 26)
    star.mark = this.kit.marks.take()
    star.mark?.set({ x, y, z, radius: 1.9, color: STAR, fill: 0.01, alpha: 0.9 })
  }

  step(dt: number): Verdict | null {
    this.#age += dt
    this.#sky.step(dt)
    if (this.left > 6 && this.#rain.step(dt)) this.#launch()
    return this.#play(dt, true)
  }

  #play(dt: number, live: boolean): Verdict | null {
    const { kit } = this
    let news: Verdict | null = null
    this.#stars.forEach((star, i) => {
      const heard = stepFall(star, dt)
      star.crater += dt
      if (heard === 'landed') this.#land(star)
      if (heard === 'faded') this.#lose(star)
      if (star.state === 'falling') this.#dive(star, i)
      else {
        this.#tails.hide(i * 2)
        this.#tails.hide(i * 2 + 1)
      }
      if (star.state === 'landed') {
        if (live && kit.gap(star.x, star.y + 1.15, star.z) < 0.95) news = this.#take(star) ?? news
        else this.#idle(star, i)
      }
      if (star.state === 'gone') this.#bodies.hide(i)
      const rise = elastic(star.crater / 0.6)
      const sink = 1 - smooth((star.crater - 10) / 2)
      const size = star.crater < 12 ? rise * sink : 0
      if (size > 0.01) {
        this.#craters.turn(i, star.x, star.y, star.z, star.spin, size, size * 0.9, size)
        this.#craters.tint(i, ...GROUND[this.biome])
      } else this.#craters.hide(i)
    })
    this.#bodies.commit()
    this.#tails.commit()
    this.#craters.commit()
    return news
  }

  #dive(star: Star, i: number) {
    const k = clamp(star.age / star.wait)
    const run = k * k * (0.55 + 0.45 * k)
    const spot = this.#spot.set(star.x, star.y + 0.6, star.z).lerp(star.from, 1 - run)
    const back = this.#way.copy(star.from).sub(spot).normalize()
    const size = 1.5 + k * 0.5
    const angle = star.spin + star.age * 9
    const eye = this.kit.ctx.camera.quaternion
    const q = this.#turn.set(0, 0, Math.sin(angle / 2), Math.cos(angle / 2)).premultiply(eye)
    this.#bodies.pose(i, spot.x, spot.y, spot.z, q, size)
    this.#bodies.tint(i, ...STAR)
    q.setFromUnitVectors(UP, back)
    const long = 5 + 8 * k
    const wobble = 1 + Math.sin(star.age * 40) * 0.08
    this.#tails.pose(i * 2, spot.x - back.x * 0.5, spot.y - back.y * 0.5, spot.z - back.z * 0.5, q, size * 1.25 * wobble, long, size * 1.25 * wobble)
    this.#tails.pose(i * 2 + 1, spot.x - back.x * 0.6, spot.y - back.y * 0.6, spot.z - back.z * 0.6, q, size * 0.72, long * 0.6, size * 0.72)
    if (star.mark) star.mark.fill = k * 0.98
    if (Math.random() < 0.5) this.kit.bits.toss({ shape: 'ball*', count: 1, x: spot.x, y: spot.y, z: spot.z, colors: GOLD, out: 1.5, up: 1, size: 0.34, life: 0.5, gravity: 1, spread: 0.4 })
  }

  #land(star: Star) {
    const { kit } = this
    const { x, y, z } = star
    star.crater = 0
    kit.bits.toss({ shape: 'ball', count: 9, x, y: y + 0.3, z, colors: [GROUND[this.biome], ...DUST], out: 6.5, up: 2.4, size: 1.05, life: 0.85, gravity: 1.5, drag: 3.2, spread: 0.5, end: 0 })
    kit.bits.toss({ shape: 'chunk', count: 7, x, y: y + 0.3, z, colors: [GROUND[this.biome]], out: 5, up: 7.5, size: 0.42, life: 1.2, gravity: 17, drag: 0.4, bounce: 0.35 })
    kit.bits.toss({ shape: 'star*', count: 6, x, y: y + 0.6, z, colors: GOLD, out: 7, up: 6, size: 0.4, life: 0.6, gravity: 9, drag: 1.5 })
    kit.wave(x, y, z, 6, WHITE)
    kit.shake(0.32, x, z)
    kit.voice.say('thud', { position: { x, y, z }, near: 14, rate: 0.95 + Math.random() * 0.15 })
    kit.world.physics.blast({ x, y: y + 0.2, z }, 2.8, 2.4)
    star.mark?.set({ radius: 1.5, fill: 0, alpha: 0.7, arrow: 3, beam: 20 })
  }

  #idle(star: Star, i: number) {
    const rest = star.stay - star.age
    const blink = rest < 3 && Math.sin(star.age * 18) > 0.35
    const grow = elastic(star.age / 0.7) * (1 - smooth((star.age - star.stay + 0.35) / 0.35))
    const hop = Math.abs(Math.sin(star.age * 3.1)) * 0.35
    if (blink || grow <= 0.01) this.#bodies.hide(i)
    else this.#bodies.turn(i, star.x, star.y + 1.05 + hop, star.z, star.spin + star.age * 2.6, 1.55 * grow)
    if (star.mark) star.mark.alpha = blink ? 0.2 : 0.7
  }

  #take(star: Star) {
    const { kit } = this
    const { x, y, z } = star
    const { flow } = kit
    this.#drop(star)
    star.crater = 1
    kit.bits.toss({ shape: 'star*', count: 12, x, y: y + 1.2, z, colors: GOLD, out: 5.5, up: 6, size: 0.55, life: 0.8, gravity: 8, drag: 1.4, vx: flow.x * 0.8, vz: flow.z * 0.8 })
    kit.voice.say('star', { rate: semitone(rung(this.done)) })
    kit.wave(x, y, z, 4, STAR)
    return this.count()
  }

  #lose(star: Star) {
    this.#drop(star)
    star.crater = 9.5
    this.kit.bits.toss({ shape: 'ball', count: 4, x: star.x, y: star.y + 1, z: star.z, colors: DUST, out: 1.5, up: 1, size: 0.5, life: 0.5, gravity: -1 })
  }

  peek() {
    return this.#stars.filter(({ state }) => state === 'landed')
  }

  leave() {
    this.#sky.goal = 0
    this.#sky.rate = 0.9
    for (const star of this.#stars) {
      if (star.state !== 'gone') this.#lose(star)
      star.crater = Math.max(star.crater, 9.5)
    }
  }

  fade(dt: number) {
    this.#sky.step(dt)
    this.#play(dt, false)
    if (this.#sky.weight > 0) return false
    this.#sky.rate = 1.1
    return true
  }

  shut() {
    this.#sky.drop()
    super.shut()
  }
}
