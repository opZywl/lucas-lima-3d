import { ExtrudeGeometry, MeshBasicNodeMaterial, Quaternion, Shape, Vector3 } from 'three/webgpu'
import { vec3 } from 'three/tsl'
import { Crowd } from '../crowd'
import { clamp, damp, elastic, mix, seeded, smooth } from '../ease'
import { Downpour, Splashes } from '../downpour'
import type { Mark } from '../marks'
import { Play, type Verdict } from '../play'
import { Rainbow } from '../rainbow'
import { rung } from '../rules/slalom'
import { Strike, zigzag } from '../rules/strike'
import { FLASH, GREY } from '../skies'
import { Spell } from '../spell'
import { GOLD, WHITE, tone, tones, type Tone } from '../tones'
import { semitone } from '../voice'

const SLOTS = 3
const CLOUDS = SLOTS + 8
const RADIUS = 3.6
const HIGH = 14
const DROPS = { low: 220, medium: 420, high: 640, ultra: 800 }
const FEET = 25
const AHEAD = 64
const YELLOW = tone('#ffe04a')
const DARK = tone('#7468c4')
const FAIR = tone('#fff4fb')
const WATER = tones('#d6f1ff', '#9fd4ff')
const UP = new Vector3(0, 1, 0)

const bolt = () => {
  const points = zigzag(6, 0.13, seeded(12))
  const wide = (k: number) => mix(0.012, 0.036, k)
  const shape = new Shape()
  points.forEach(([x, y], i) => (i ? shape.lineTo(x + wide(y), y) : shape.moveTo(x + wide(y), y)))
  for (let i = points.length - 1; i >= 0; i--) shape.lineTo(points[i][0] - wide(points[i][1]), points[i][1] - (i && i < points.length - 1 ? 0.03 : 0))
  shape.closePath()
  const geometry = new ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1, curveSegments: 1 })
  geometry.translate(0, 0, -0.01)
  geometry.deleteAttribute('uv')
  return geometry
}

export default class Storm extends Play {
  #rain!: Downpour
  #splash!: Splashes
  #clouds!: Crowd
  #bolts!: Crowd
  #bow!: Rainbow
  #sky!: Spell
  #flash!: Spell
  #strikes = Array.from({ length: SLOTS }, () => ({ strike: new Strike(), mark: null as Mark | null, yaw: 0, spark: 0 }))
  #seat = Array.from({ length: CLOUDS }, () => new Vector3())
  #puff = new Float32Array(CLOUDS).fill(1)
  #shade = 0
  #age = 0
  #next = 0
  #wet = 0
  #rumble = 0
  #ending = 0
  #spot = new Vector3()
  #q = new Quaternion()
  #tilt = new Quaternion()
  #feet = [new Vector3(), new Vector3()]

  async build() {
    const { kit, group } = this
    await kit.models.load()
    const { engine } = kit.world
    this.#rain = new Downpour('rain', DROPS[kit.ctx.quality.tier], WATER[0], WATER[1])
    this.#splash = new Splashes(engine, 90, tone('#e4f6ff'))
    this.#clouds = kit.cast('cloud', CLOUDS, { tinted: true, shadow: false })
    const hot = new MeshBasicNodeMaterial({ fog: false })
    hot.colorNode = vec3(4.2, 3.9, 2.2)
    this.#bolts = new Crowd('bolts', bolt(), hot, SLOTS)
    this.#bow = new Rainbow()
    group.add(this.#rain.mesh, this.#splash.mesh, this.#clouds.mesh, this.#bolts.mesh, this.#bow.mesh)
    this.#sky = new Spell(engine.sky, GREY)
    this.#flash = new Spell(engine.sky, FLASH)
    this.#flash.rate = 7
    await Promise.all([kit.enter(group), kit.bits.prepare(['star*', 'ball', 'chunk', 'drop'])])
    group.visible = false
  }

  open() {
    const { position } = this.kit.car
    this.#age = this.#wet = this.#rumble = this.#ending = this.#shade = 0
    this.#next = 0.8
    this.#puff.fill(1)
    this.#seat.forEach((seat, i) => this.#home(i, seat).setY(position.y + 30))
    for (const slot of this.#strikes) slot.strike.stop()
    this.#bolts.clear()
    this.#bow.mesh.visible = false
    this.#sky.goal = 1
    this.group.visible = true
    return true
  }

  #home(i: number, out: Vector3) {
    const { position } = this.kit.car
    if (i < SLOTS) return out.set(position.x, position.y + 40, position.z)
    const { elements } = this.kit.ctx.camera.matrixWorld
    const n = i - SLOTS
    const angle = Math.atan2(-elements[8], -elements[10]) + (n / (CLOUDS - SLOTS - 1) - 0.5) * 2.7
    const far = 37 + ((n * 7) % 5) * 3.6
    return out.set(position.x + Math.sin(angle) * far, position.y + 14.5 + (n % 3) * 2.1, position.z + Math.cos(angle) * far)
  }

  soon(dt: number) {
    this.#weather(dt, 0.45)
  }

  #weather(dt: number, wanted: number) {
    const { kit } = this
    this.#age += dt
    this.#wet = damp(this.#wet, wanted, 0.9, dt)
    this.#sky.step(dt)
    this.#flash.step(dt)
    const { camera } = kit.ctx
    this.#rain.step(dt, camera, 7, -25, 3.4, this.#wet)
    this.#splash.step(dt, kit.car.position, this.#wet)
    this.#rumble -= dt
    if (this.#rumble <= 0 && this.#wet > 0.2) {
      this.#rumble = 5 + Math.random() * 5
      kit.voice.say('thunder', { volume: 0.35, rate: 0.7 + Math.random() * 0.2 })
    }
  }

  #drift(dt: number, leaving: number) {
    const out = smooth((this.#ending - 7.5) / 1.4)
    this.#seat.forEach((seat, i) => {
      const slot = this.#strikes[i]
      const busy = !!slot?.strike.live
      const spot = this.#home(i, this.#spot)
      const foot = leaving > 0 && i < 2
      if (busy) spot.set(slot.strike.at.x, slot.strike.at.y + HIGH, slot.strike.at.z)
      if (foot) spot.copy(this.#feet[i])
      if (busy && slot.strike.age <= dt * 1.5) seat.set(spot.x, spot.y + 9, spot.z)
      if (foot && leaving < 0.1) seat.copy(spot)
      seat.lerp(spot, 1 - Math.exp(-(busy || foot ? 5 : 0.8) * dt))
      const swell = busy ? 1 + slot.strike.fill * 0.35 + (slot.strike.since > 0 ? 0.3 * Math.exp(-slot.strike.since * 9) : 0) : 1
      this.#puff[i] += (swell - this.#puff[i]) * Math.min(1, dt * 7)
      const shown = i >= SLOTS ? elastic(clamp(this.#age / 2.4 - (i - SLOTS) * 0.1)) : busy ? elastic(clamp(slot.strike.age / 0.7)) : foot ? elastic(clamp((this.#ending - 0.6) / 1.2)) : 0
      const size = (i < SLOTS ? 1.25 : 3.1) * shown * (1 - out) * this.#puff[i] * (1 + Math.sin(this.#age * 1.3 + i) * 0.04)
      if (size <= 0.01) return this.#clouds.hide(i)
      const charge = busy ? slot.strike.fill ** 3 * 0.5 : 0
      this.#clouds.turn(i, seat.x, seat.y, seat.z, i * 1.9, size * 1.15, size * 0.86, size)
      this.#clouds.tint(i, mix(DARK[0], FAIR[0], leaving) + charge, mix(DARK[1], FAIR[1], leaving) + charge, mix(DARK[2], FAIR[2], leaving) + charge * 0.6)
    })
    this.#clouds.commit()
  }

  #begin() {
    const slot = this.#strikes.find(({ strike }) => !strike.live)
    if (!slot || !this.kit.ahead(6, 17, 0.8, 2.2, this.#spot)) return
    const { x, y, z } = this.#spot
    if (this.#strikes.some(({ strike }) => strike.live && Math.hypot(strike.at.x - x, strike.at.z - z) < 8)) return
    slot.strike.start(x, y, z, this.done < 2 ? 3.3 : 2.7)
    slot.yaw = Math.random() * Math.PI * 2
    slot.spark = 0
    slot.mark = this.kit.marks.take()
    slot.mark?.set({ x, y, z, radius: RADIUS, color: YELLOW, fill: 0.01, alpha: 0.95, arrow: 3 })
  }

  step(dt: number): Verdict | null {
    this.#weather(dt, 1)
    this.#next -= dt
    if (this.#next <= 0 && this.left > 3) {
      this.#next = 1.9
      this.#begin()
    }
    const news = this.#strike(dt, true)
    this.#drift(dt, 0)
    return news
  }

  #strike(dt: number, live: boolean): Verdict | null {
    const { kit } = this
    let news: Verdict | null = null
    this.#strikes.forEach((slot, i) => {
      const { strike, mark } = slot
      const heard = strike.step(dt)
      const { x, y, z } = strike.at
      if (strike.live && strike.since < 0) {
        if (mark) {
          mark.fill = Math.max(0.01, strike.fill * 0.98)
          mark.alpha = strike.fill > 0.75 && Math.sin(strike.age * 32) > 0.3 ? 0.5 : 0.95
        }
        slot.spark -= dt
        if (slot.spark <= 0) {
          slot.spark = 0.3 - strike.fill * 0.24
          kit.bits.toss({ shape: 'star*', count: 1, x, y: y + 0.4, z, colors: [YELLOW, WHITE], out: 2.4, up: 4 + strike.fill * 4, size: 0.34, life: 0.45, gravity: 4, spread: 1.6 })
        }
      }
      if (heard === 'hit') news = this.#hit(slot, live) ?? news
      if (heard === 'over') {
        mark?.free()
        slot.mark = null
      }
      const age = strike.since
      if (!strike.live || age < 0 || age > 0.42 || (age > 0.12 && age < 0.17) || (age > 0.27 && age < 0.31)) return this.#bolts.hide(i)
      const { camera } = kit.ctx
      const face = Math.atan2(camera.position.x - x, camera.position.z - z) + (age > 0.14 ? Math.PI : 0)
      const thick = 1.5 - smooth(age / 0.42) * 1.1
      this.#q.setFromAxisAngle(UP, face + Math.sin(slot.yaw) * 0.3)
      this.#bolts.pose(i, x, y, z, this.#q.multiply(this.#tilt.identity()), HIGH * thick, HIGH, HIGH * thick)
    })
    this.#bolts.commit()
    return news
  }

  #hit(slot: { strike: Strike; mark: Mark | null }, live: boolean): Verdict | null {
    const { kit } = this
    const { x, y, z } = slot.strike.at
    if (!kit.calm) this.#flash.weight = 0.85
    kit.voice.say('thunder', { position: { x, y: y + 4, z }, near: 34 })
    kit.voice.say('zap', { position: { x, y, z }, near: 18 })
    kit.shake(0.4, x, z)
    kit.wave(x, y, z, 9, WHITE)
    kit.world.physics.dynamics.blast({ x, y: y + 0.2, z }, 5, 5)
    kit.bits.toss({ shape: 'chunk', count: 6, x, y: y + 0.3, z, colors: [tone('#8f7fd8')], out: 5, up: 8, size: 0.4, life: 1, gravity: 18, bounce: 0.3 })
    kit.bits.toss({ shape: 'ball', count: 6, x, y: y + 0.3, z, colors: [WHITE, WATER[0]], out: 5, up: 1.5, size: 1, life: 0.7, gravity: -1, drag: 3 })
    if (slot.mark) slot.mark.set({ fill: 0, alpha: 0.5, arrow: 0 })
    const { position } = kit.car
    if (!live || kit.away(x, z) > RADIUS + 0.7 || Math.abs(position.y - y) > 4) return null
    kit.nudge(0, 6.2, 0)
    kit.bits.toss({ shape: 'star*', count: 16, x: position.x, y: position.y + 1.4, z: position.z, colors: [YELLOW, WHITE], out: 8, up: 7, size: 0.6, life: 0.9, gravity: 9, drag: 1 })
    kit.voice.say('star', { rate: semitone(rung(this.done * 2)) })
    return this.count()
  }

  peek() {
    return this.#strikes.filter(({ strike }) => strike.live && strike.since < 0).map(({ strike }) => strike.at)
  }

  leave() {
    const { kit } = this
    this.#sky.goal = 0
    this.#sky.rate = 0.7
    this.#ending = 0
    for (const slot of this.#strikes) {
      slot.strike.stop()
      slot.mark?.free()
      slot.mark = null
    }
    this.#bolts.clear()
    this.#bow.stand(kit.ctx.camera, kit.car.position.y, AHEAD)
    const { mesh } = this.#bow
    this.#feet.forEach((foot, i) => {
      const side = (i ? 1 : -1) * FEET
      foot.set(mesh.position.x + Math.cos(mesh.rotation.y) * side, 0, mesh.position.z - Math.sin(mesh.rotation.y) * side)
      foot.y = kit.ctx.ground.height(foot.x, foot.z) + 1
    })
    mesh.visible = true
    this.#bow.drawn.value = 0
    this.#bow.power.value = 1
    kit.bits.toss({ shape: 'star*', count: 6, x: kit.car.position.x, y: kit.car.position.y + 2, z: kit.car.position.z, colors: GOLD, out: 4, up: 5, size: 0.5, life: 0.9 })
  }

  fade(dt: number) {
    this.#ending += dt
    const t = this.#ending
    this.#weather(dt, 0)
    this.#shade = smooth(t / 2)
    this.#drift(dt, this.#shade)
    const out = smooth((t - 7.5) / 1.6)
    this.#bow.drawn.value = smooth((t - 0.8) / 2.4) * 1.03
    this.#bow.power.value = 1 - out
    if (t < 9.6 || this.#sky.weight > 0) return false
    this.#sky.rate = 1.1
    return true
  }

  shut() {
    this.#sky.drop()
    this.#flash.drop()
    for (const slot of this.#strikes) slot.mark?.free()
    super.shut()
  }
}

