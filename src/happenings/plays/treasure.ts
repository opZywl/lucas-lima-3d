import { Group, Mesh } from 'three/webgpu'
import type { Text } from '../../types'
import places from '@shared/happenings.json'
import { Spring, backOut, clamp, elastic, mix, smooth } from '../ease'
import type { Mark } from '../marks'
import { Play, type Verdict, type Words } from '../play'
import { Scamper } from '../rules/scamper'
import { SHOW, Sonar, heat, pitch, word } from '../rules/sonar'
import { rung } from '../rules/slalom'
import { GOLD, PARTY, SAND, WHITE, tone, type Tone } from '../tones'
import { semitone } from '../voice'

const COLD = tone('#3aa2ff')
const WARM = tone('#ffb21f')
const HOT = tone('#ff3b50')
const RED = tone('#ff4058')
const DIG = 1.35
const SHOWN = 3.2
const FLIGHT = 0.95
const ASIDE = 4.4
const CATCH = 1.25
const DOTS = 5
const DOT = 0.07
const HINT = 0.55
const LOST = 0.7
const RUNNING: Text = { en: 'CATCH IT!', pt: 'PEGA!' }
const RICH: Words = [{ en: 'THREE CHESTS.', pt: 'TRÊS BAÚS.' }, { en: 'one of them in good shape', pt: 'um deles em ótima forma' }]
const AWAY: Words = [{ en: 'THE CHEST GOT AWAY.', pt: 'O BAÚ FUGIU.' }, { en: 'it was faster than it looked', pt: 'corria mais do que parecia' }]

const blend = (warmth: number): Tone => {
  const [a, b, k] = warmth < 0.5 ? [COLD, WARM, warmth * 2] : [WARM, HOT, warmth * 2 - 1]
  return [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]
}

export default class Treasure extends Play {
  #chest = new Group()
  #lid!: Mesh
  #cross!: Mesh
  #sonar = new Sonar()
  #spot = { x: 0, y: 0, z: 0 }
  #found = -1
  #warmth = 0
  #seen = 0
  #lidded = new Spring(0, 120, 7)
  #from = { x: 0, y: 0, z: 0 }
  #coins = 0
  #side = 1
  #mark: Mark | null = null
  #left = 0
  #scamper = new Scamper()
  #fleeing = false
  #fled = false
  #dots = { left: 0, wait: 0, turn: 0, rest: 0 }

  async build() {
    const { kit, group } = this
    await kit.models.load()
    const part = (name: string) => {
      const mesh = new Mesh(kit.models.get(name), kit.models.paint)
      mesh.castShadow = mesh.receiveShadow = true
      return mesh
    }
    this.#lid = part('lid')
    this.#lid.position.set(0, 0.93, 0.625)
    this.#cross = part('cross')
    this.#chest.add(part('chest'), this.#lid)
    group.add(this.#chest, this.#cross)
    await Promise.all([kit.enter(group), kit.bits.prepare(['ball', 'chunk', 'star*'])])
    group.visible = false
  }

  open() {
    this.#found = -1
    this.#fleeing = this.#fled = false
    this.#dots.left = 0
    this.#chest.visible = this.#cross.visible = false
    if (!this.#hide(30, 62)) return false
    this.group.visible = true
    return true
  }

  #hide(near: number, far: number) {
    const { kit } = this
    const sand = (places.sand as unknown as Record<string, number[]>)[this.biome]
    if (!sand) return false
    const [x0, z0, x1, z1] = sand
    for (let i = 0; i < 90; i++) {
      const loose = i / 90
      const x = x0 + Math.random() * (x1 - x0)
      const z = z0 + Math.random() * (z1 - z0)
      const away = kit.away(x, z)
      if (away < near * (1 - loose * 0.5) || away > far * (1 + loose)) continue
      const y = kit.free(x, z, 2.2, 9)
      if (Number.isNaN(y) || y < 0.5) continue
      Object.assign(this.#spot, { x, y, z })
      this.#seen = 0
      return true
    }
    return false
  }

  get score() {
    const { t } = this.kit.world.ui.locale
    if (this.#fleeing) return `${this.done}/${this.goal} ${t(RUNNING)}`
    return this.#found >= 0 ? `${this.done}/${this.goal}` : `${this.done}/${this.goal} ${t(word(this.#warmth))}`
  }

  step(dt: number): Verdict | null {
    const { kit } = this
    if (this.#found >= 0) {
      this.#show(dt)
      if (this.done >= this.goal) return 'won'
      if (this.#found < SHOWN) return null
      this.#found = -1
      this.#chest.visible = false
      this.#mark?.free()
      this.#mark = null
      if (!this.#hide(24, 52)) this.#hide(10, 120)
      return null
    }
    if (this.#fleeing) return this.#chase(dt)
    const { x, y, z } = this.#spot
    const away = kit.away(x, z)
    this.#warmth = heat(away)
    if (this.#sonar.step(dt, this.#warmth)) this.#ping()
    this.#point(dt)
    const shown = away < SHOW
    if (shown && this.#seen === 0) {
      kit.voice.say('dig', { position: this.#spot, near: 14 })
      kit.bits.toss({ shape: 'ball', count: 9, x, y: y + 0.2, z, colors: SAND, out: 4, up: 3.4, size: 0.7, life: 0.7, gravity: 7, spread: 1.2 })
    }
    this.#seen = shown || this.#seen > 0 ? this.#seen + dt : 0
    this.#cross.visible = this.#seen > 0
    if (this.#seen > 0) {
      const grow = elastic(this.#seen / 0.8)
      this.#cross.position.set(x, y + 0.04, z)
      this.#cross.rotation.y = 0.4
      this.#cross.scale.set(grow, grow * (1 + 0.5 * Math.abs(Math.sin(this.#seen * 5))), grow)
      this.#mark ??= kit.marks.take()
      this.#mark?.set({ x, y, z, radius: 3, color: RED, alpha: 0.9, fill: 0.01, arrow: 3 })
    }
    if (away > DIG + 1.1 || !shown) return null
    if (this.done < this.goal - 1 || this.#fled) return this.#dig()
    this.#flee()
    return null
  }

  #flee() {
    const { kit } = this
    const { x, y, z } = this.#spot
    this.#fleeing = this.#fled = true
    this.#cross.visible = false
    this.#scamper.start(this.#spot, kit.car.position)
    this.place = this.#scamper.at
    this.#chest.visible = true
    this.#mark?.set({ radius: 2.3, color: WARM, alpha: 0.9, arrow: 3.6 })
    kit.bits.toss({ shape: 'ball', count: 14, x, y: y + 0.3, z, colors: SAND, out: 6, up: 6, size: 1, life: 0.9, gravity: 12, spread: 1 })
    kit.bits.toss({ shape: 'star*', count: 8, x, y: y + 1.6, z, colors: GOLD, out: 6, up: 6, size: 0.55, life: 0.8, gravity: 9 })
    kit.voice.say('dig', { rate: 0.8 })
    kit.voice.say('whoosh', { rate: 1.7, volume: 1.2 })
  }

  #floor = (x: number, z: number) => {
    const y = this.kit.free(x, z, 0.9, 7)
    return y < 0.35 ? NaN : y
  }

  #chase(dt: number): Verdict | null {
    const { kit } = this
    const runner = this.#scamper
    const landed = runner.step(dt, kit.car.position, this.#floor)
    const { x, y, z } = runner.at
    const { hop, yaw } = runner
    const jaw = runner.startled ? 1.5 : 0.25 + Math.abs(Math.sin(runner.phase * 0.5)) * 0.95
    const squash = runner.startled ? 1.16 : 0.84 + hop * 0.26
    const size = 1.5
    this.#chest.position.set(x, y + hop * 0.95, z)
    this.#chest.rotation.set(runner.startled ? 0 : -0.16, yaw + Math.PI, Math.sin(runner.phase) * 0.2, 'YXZ')
    this.#chest.scale.set(size * (2 - squash), size * squash, size * (2 - squash))
    this.#lid.rotation.x = jaw
    this.#mark?.set({ x, y, z })
    if (landed) {
      kit.bits.toss({ shape: 'ball', count: 3, x, y: y + 0.2, z, colors: SAND, out: 2.6, up: 2, size: 0.6, life: 0.5, gravity: 5, spread: 0.6 })
      kit.bits.toss({ shape: 'ball', count: 1, x, y: y + 1.6, z, colors: GOLD, out: 2, up: 6, size: 0.36, life: 1.1, gravity: 15, bounce: 0.45 })
      kit.voice.say('pop', { position: runner.at, near: 26, rate: 0.9 + Math.random() * 0.5, volume: 0.8 })
    }
    if (runner.startled || kit.gap(x, y + 0.7, z) > CATCH) return null
    this.#fleeing = false
    this.place = null
    Object.assign(this.#spot, { x, y, z })
    return this.#dig()
  }

  #point(dt: number) {
    const { kit } = this
    const dots = this.#dots
    dots.rest -= dt
    if (dots.left <= 0) return
    dots.wait -= dt
    if (dots.wait > 0) return
    dots.wait = DOT
    const far = 3.6 + (DOTS - dots.left) * 1.7
    dots.left--
    const { position } = kit.car
    const x = position.x + Math.sin(dots.turn) * far
    const z = position.z + Math.cos(dots.turn) * far
    kit.bits.toss({ shape: 'ball', count: 1, x, y: kit.floor(x, z) + 0.4, z, colors: [blend(this.#warmth)], out: 0, up: 4.4, size: 0.5 + (DOTS - dots.left) * 0.07, vary: 0, life: 0.75, gravity: 9, spread: 0 })
  }

  #ping() {
    const { kit } = this
    const { position } = kit.car
    const warmth = this.#warmth
    kit.voice.say('beep', { rate: pitch(warmth), volume: 0.55 + warmth * 0.45 })
    kit.wave(position.x, position.y, position.z, 3.6 + warmth * 3.4, blend(warmth))
    const dots = this.#dots
    if (dots.rest > 0) return
    dots.rest = HINT
    dots.left = DOTS
    dots.wait = 0
    dots.turn = Math.atan2(this.#spot.x - position.x, this.#spot.z - position.z) + (Math.random() * 2 - 1) * LOST * (1 - warmth)
  }

  #dig(): Verdict | null {
    const { kit } = this
    const { x, y, z } = this.#spot
    this.#found = 0
    this.#coins = 0
    this.#left = 0
    this.#cross.visible = false
    this.#lidded.value = this.#lidded.speed = 0
    Object.assign(this.#from, { x, y, z })
    this.#side = 1
    this.#land()
    if (Number.isNaN(kit.free(this.#spot.x, this.#spot.z, 1.4, 9))) this.#side = -1
    this.#mark?.set({ alpha: 0, arrow: 0 })
    kit.bits.toss({ shape: 'ball', count: 14, x, y: y + 0.3, z, colors: SAND, out: 6, up: 6, size: 1, life: 0.9, gravity: 12, spread: 1 })
    kit.bits.toss({ shape: 'chunk', count: 8, x, y: y + 0.3, z, colors: SAND, out: 5, up: 9, size: 0.45, life: 1.2, gravity: 17, bounce: 0.3 })
    kit.voice.say('dig', { rate: 0.8 })
    kit.voice.say('smash', { rate: 0.8, volume: 0.7 })
    kit.shake(0.22)
    return null
  }

  #land() {
    const { kit } = this
    const { position, forward } = kit.car
    const ahead = 6 + Math.min(9, kit.pace)
    const x = position.x + forward.x * ahead - forward.z * this.#side * ASIDE
    const z = position.z + forward.z * ahead + forward.x * this.#side * ASIDE
    Object.assign(this.#spot, { x, y: kit.floor(x, z), z })
  }

  #show(dt: number): void {
    const { kit } = this
    if (this.#found < FLIGHT) this.#land()
    const before = this.#found
    this.#found += dt
    const t = this.#found
    const { x, y, z } = this.#spot
    const from = this.#from
    const k = clamp(t / FLIGHT)
    const run = smooth(k)
    const px = mix(from.x, x, run)
    const pz = mix(from.z, z, run)
    const py = mix(from.y, y, run) + Math.sin(k * Math.PI) * 5.4 + (k >= 1 ? Math.abs(Math.sin((t - FLIGHT) * 7)) * 0.6 * Math.exp(-(t - FLIGHT) * 4) : 0)
    const { camera } = kit.ctx
    const face = Math.atan2(camera.position.x - px, camera.position.z - pz) + Math.PI
    const land = clamp((t - FLIGHT) / 0.5)
    const squash = k < 1 ? 1.12 : mix(0.66, 1, elastic(land))
    const out = 1 - backOut(clamp((t - SHOWN + 0.4) / 0.4), 0.6)
    const size = 1.5 * smooth(t / 0.2) * Math.max(0.001, out)
    this.#chest.visible = true
    this.#chest.position.set(px, py, pz)
    this.#chest.rotation.set(0, face + (1 - run) * 7, 0)
    this.#chest.scale.set(size * (2 - squash), size * squash, size * (2 - squash))
    this.#lidded.goal = t > 1.02 ? 1.9 : 0.06
    this.#lid.rotation.x = Math.max(0, this.#lidded.step(dt))
    if (before < 1.02 && t >= 1.02) {
      kit.voice.say('thud', { position: this.#spot, near: 12 })
      kit.voice.say('gift', { rate: semitone(rung(this.done * 2)) })
      kit.wave(x, y, z, 6, WARM)
      kit.confetti(x, y + 1.6, z, 0.7)
      this.done = Math.min(this.goal, this.done + 1)
    }
    if (t < 1.05 || t > 2.3) return
    this.#left -= dt
    if (this.#left > 0) return
    this.#left = 0.07
    this.#coins++
    kit.bits.toss({ shape: 'ball', count: 2, x, y: y + 1.6, z, colors: GOLD, out: 2.6, up: 8.5, size: 0.42, life: 1.4, gravity: 15, bounce: 0.45, spread: 0.4 })
    if (this.#coins % 3 === 0) kit.bits.toss({ shape: 'star*', count: 1, x, y: y + 1.8, z, colors: [WHITE, ...PARTY], out: 3, up: 7, size: 0.45, life: 0.9, gravity: 9 })
    if (this.#coins % 2) kit.voice.say('pop', { rate: 1.4 + Math.random() * 0.5, volume: 0.4 })
  }

  peek() {
    return this.#found >= 0 ? [] : [this.#fleeing ? this.#scamper.at : this.#spot]
  }

  timeUp(): Verdict {
    if (this.#found < 0 || this.done < this.goal - 1) return 'lost'
    this.done = this.goal
    return 'won'
  }

  words(verdict: Verdict) {
    return verdict === 'won' ? RICH : this.#fleeing ? AWAY : null
  }

  leave() {
    this.#mark?.free()
    this.#mark = null
    this.#cross.visible = false
  }

  fade(dt: number) {
    if (this.#found >= 0 && this.#found < SHOWN) {
      this.#show(dt)
      return false
    }
    if (this.#fleeing) {
      this.#fleeing = false
      const { x, y, z } = this.#scamper.at
      this.kit.bits.toss({ shape: 'ball', count: 16, x, y: y + 0.6, z, colors: SAND, out: 5, up: 6, size: 1.1, life: 0.9, gravity: 10, spread: 1 })
      this.kit.voice.say('dig', { position: this.#scamper.at, near: 30 })
    }
    this.#chest.visible = false
    return true
  }

  shut() {
    this.#mark?.free()
    this.#mark = null
    super.shut()
  }
}
