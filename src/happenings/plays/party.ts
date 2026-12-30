import { AdditiveBlending, ConeGeometry, DoubleSide, Mesh, MeshBasicNodeMaterial, Quaternion, Vector3 } from 'three/webgpu'
import { abs, normalView, positionView, positionViewDirection, smoothstep, uv, varyingProperty, vec4 } from 'three/tsl'
import { Crowd } from '../crowd'
import { clamp, damp, elastic, smooth } from '../ease'
import type { Mark } from '../marks'
import { Play, type Verdict } from '../play'
import { Beat, melody, nextTile, type Tile } from '../rules/beat'
import { DISCO } from '../skies'
import { Spell } from '../spell'
import { INK, PARTY, WHITE, tone, type Tone } from '../tones'
import { semitone } from '../voice'

const TILES = 13
const LIT = 3
const ROOMS = [3, 2.3, 1.7]
const RAYS = 6
const HIGH = 10
const HIT = 1.2
const HOPS = 26
const POSE = 7
const DOWN = new Vector3(0, -1, 0)
const BAR = 12
const HUE = 0.72
const SLOW = 0.9
const QUICK = 2
const LAMP = tone('#12e6ff')

export default class Party extends Play {
  #ball!: Mesh
  #boxes!: Crowd
  #rays!: Crowd
  #skies: Spell[] = []
  #beat = new Beat()
  #tiles: Tile[] = []
  #marks: (Mark | null)[] = []
  #glow = new Float32Array(TILES)
  readonly #lit: number[] = []
  readonly #aim = { x: 0, y: 0, z: 0 }
  #seats: { x: number; y: number; z: number; yaw: number }[] = []
  #walls: number[] = []
  #spot = new Vector3()
  #way = new Vector3()
  #q = new Quaternion()
  #age = 0
  #gone = 0
  #hue = 0

  async build() {
    const { kit, group } = this
    await kit.models.load()
    this.#ball = new Mesh(kit.models.get('disco'), kit.models.paint)
    this.#ball.castShadow = true
    this.#boxes = kit.cast('speaker', 2)
    const light = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: DoubleSide, blending: AdditiveBlending })
    const along: any = (uv() as any).y
    const near = smoothstep(5, 18, (positionView as any).z.negate())
    const side = smoothstep(0.04, 0.8, abs((normalView as any).dot(positionViewDirection)))
    light.forceSinglePass = true
    light.colorNode = vec4((varyingProperty as any)('vec3', 'vInstanceColor').mul(smoothstep(0, 1, along)).mul(near).mul(side).mul(0.46), 1)
    this.#rays = new Crowd('rays', new ConeGeometry(1, 1, 18, 1, true).translate(0, -0.5, 0), light, RAYS, { tinted: true, order: 6 })
    group.add(this.#ball, this.#boxes.mesh, this.#rays.mesh)
    this.#skies = DISCO.map((mood) => Object.assign(new Spell(kit.world.engine.sky, mood), { rate: SLOW }))
    await Promise.all([kit.enter(group), kit.bits.prepare(['note', 'heart*', 'paper', 'star*', 'ball'])])
    group.visible = false
  }

  open() {
    const { kit } = this
    if (kit.plain(9, 34, 14, this.#spot) < 0.5) return false
    const { x, y, z } = this.#spot
    this.place = { x, y, z }
    this.#tiles = []
    for (const room of ROOMS) {
      for (let i = 0; i < 140 && this.#tiles.length < TILES; i++) {
        const angle = i * 2.4
        const far = 5 + (i % 8) * 1.8 + Math.random()
        const tx = x + Math.cos(angle) * far
        const tz = z + Math.sin(angle) * far
        if (this.#tiles.some((tile) => Math.hypot(tile.x - tx, tile.z - tz) < 4.6)) continue
        const ty = kit.free(tx, tz, room, 9)
        if (Number.isNaN(ty) || Math.abs(ty - y) > 3 || !kit.sees(this.#spot, tx, ty, tz)) continue
        this.#tiles.push({ x: tx, y: ty, z: tz })
      }
      if (this.#tiles.length > 8) break
    }
    if (this.#tiles.length < 6) return false
    this.#marks = this.#tiles.map((tile, i) => kit.marks.take()?.set({ ...tile, kind: 'tile', radius: 0.01, color: PARTY[i % PARTY.length], alpha: 0.5, turn: (i * 0.7) % 1.5 }) ?? null)
    this.#seats = []
    for (const side of [-1, 1]) {
      for (let i = 0; i < 12; i++) {
        const angle = side * (1.2 + i * 0.22)
        const sx = x + Math.cos(angle) * (4.2 + i * 0.5)
        const sz = z + Math.sin(angle) * (4.2 + i * 0.5)
        const sy = kit.free(sx, sz, 1, 9)
        if (Number.isNaN(sy) || this.#tiles.some((tile) => Math.hypot(tile.x - sx, tile.z - sz) < 2.9)) continue
        const { position } = kit.car
        this.#seats.push({ x: sx, y: sy, z: sz, yaw: Math.atan2(sx - position.x, sz - position.z) })
        break
      }
    }
    this.#walls = kit.world.physics.addStatics(this.#seats.map((seat) => ({ shape: 'box' as const, at: [seat.x, seat.y + 1.25, seat.z], half: [0.85, 1.25, 0.65], yaw: seat.yaw, surface: 'wood' as const })))
    this.#beat = new Beat()
    this.#lit.length = 0
    this.#age = this.#gone = this.#hue = 0
    this.#glow.fill(0)
    for (const sky of this.#skies) sky.rate = SLOW
    this.#skies[0].goal = HUE
    this.group.visible = true
    return true
  }

  soon(dt: number) {
    this.#dance(dt, false)
  }

  go() {
    const { position } = this.kit.car
    while (this.#lit.length < Math.min(LIT, this.#tiles.length - 2)) this.#lit.push(nextTile(this.#tiles, this.#lit, position.x, position.z, Math.random))
    this.place = this.#aim
    this.#point()
  }

  #point() {
    let gap = Infinity
    for (const i of this.#lit) {
      const { x, y, z } = this.#tiles[i]
      const away = this.kit.away(x, z)
      if (away >= gap) continue
      gap = away
      this.#aim.x = x
      this.#aim.y = y
      this.#aim.z = z
    }
  }

  #dance(dt: number, live: boolean) {
    const { kit } = this
    this.#age += dt
    for (const sky of this.#skies) sky.step(dt)
    if (this.#beat.step(dt)) this.#hit(live)
    const { punch, index } = this.#beat
    const { x, y, z } = this.#spot
    const rise = elastic(clamp(this.#age / 1.6)) * (1 - smooth(this.#gone / 0.9))
    this.#ball.visible = rise > 0.01
    this.#ball.position.set(x, y + 2 + (HIGH - 2) * rise + Math.sin(this.#age * 1.7) * 0.25, z)
    this.#ball.rotation.y = this.#age * 1.1
    this.#ball.scale.setScalar(Math.max(0.001, 1.7 * rise * (1 + punch * 0.12)))
    for (let i = 0; i < RAYS; i++) {
      const angle = this.#age * 0.7 + (i / RAYS) * Math.PI * 2
      const tilt = 0.62 + Math.sin(this.#age * 1.3 + i * 1.7) * 0.24
      this.#way.set(Math.cos(angle) * Math.sin(tilt), -Math.cos(tilt), Math.sin(angle) * Math.sin(tilt))
      this.#q.setFromUnitVectors(DOWN, this.#way)
      const [r, g, b] = PARTY[(i + index) % PARTY.length]
      const power = rise * (0.5 + punch * 0.7)
      this.#rays.tint(i, r * power, g * power, b * power)
      const long = 17
      this.#rays.pose(i, x, this.#ball.position.y, z, this.#q, 3.1 * rise, long * rise, 3.1 * rise)
    }
    this.#seats.forEach((seat, i) => {
      const beat = 1 + punch * 0.16
      this.#boxes.turn(i, seat.x, seat.y, seat.z, seat.yaw, rise * (2 - beat) * 1.05, rise * beat, rise * (2 - beat) * 1.05)
    })
    for (let i = this.#seats.length; i < 2; i++) this.#boxes.hide(i)
    this.#boxes.commit()
    this.#rays.commit()
    this.#tiles.forEach((_, i) => {
      const mark = this.#marks[i]
      if (!mark) return
      const lit = live && this.#lit.includes(i)
      this.#glow[i] = damp(this.#glow[i], lit ? 1 : 0, 9, dt)
      const on = this.#glow[i]
      mark.radius = (1.95 + on * (0.45 + punch * 0.3)) * rise
      mark.fill = 0.25 + on * 0.75 + (lit ? punch * 0.4 : 0)
      mark.alpha = 0.5 + on * 0.48 + (lit ? 0 : punch * 0.12)
      mark.arrow = lit ? 3 : 0
      mark.beam = lit ? 18 : 0
      mark.color = lit ? LAMP : INK
    })
  }

  #hit(live: boolean) {
    const { kit } = this
    const { index } = this.#beat
    kit.voice.say('thud', { volume: index % 2 ? 0.28 : 0.55, rate: index % 2 ? 1.7 : 1.1 })
    if (index % 2) kit.voice.say('pop', { volume: 0.3, rate: 1.8 })
    if (live) kit.voice.say('note', { volume: 0.5, rate: semitone(melody(index)) })
    if (index % BAR === 0) {
      this.#skies[this.#hue].goal = 0
      this.#hue = (this.#hue + 1) % this.#skies.length
      this.#skies[this.#hue].goal = HUE
    }
    for (const seat of this.#seats) kit.bits.toss({ shape: index % 2 ? 'heart*' : 'note', count: 1, x: seat.x, y: seat.y + 2.9, z: seat.z, colors: PARTY, out: 1.4, up: 3.4, size: 0.95, life: 1.5, gravity: -1.2, drag: 1.1, spin: 1.4 })
    if (index % 2 || !live) return
    const { dynamics } = kit.world.physics
    const push = { x: 0, y: 0, z: 0 }
    const { x, z } = this.#spot
    for (let i = 0; i < dynamics.count; i++) {
      const s = i * POSE
      if (Math.abs(dynamics.pose[s] - x) > HOPS || Math.abs(dynamics.pose[s + 2] - z) > HOPS || dynamics.ids[i].includes('blast')) continue
      push.y = dynamics.masses[i] * 2.5
      dynamics.kick(i, push)
    }
    if (index % 4 === 0 && !kit.car.airborne) kit.nudge(0, 1.9, 0)
  }

  step(dt: number): Verdict | null {
    this.#dance(dt, true)
    const { kit } = this
    const at = this.#lit.findIndex((i) => kit.gap(this.#tiles[i].x, this.#tiles[i].y + 0.6, this.#tiles[i].z) <= HIT)
    if (at >= 0) {
      const { x, y, z } = this.#tiles[this.#lit[at]]
      const color: Tone = PARTY[this.done % PARTY.length]
      kit.bits.toss({ shape: 'paper', count: 12, x, y: y + 0.5, z, colors: [color, WHITE], out: 6, up: 7, size: 0.4, life: 1.1, gravity: 9, drag: 1.2, spin: 9, vx: kit.flow.x * 0.6, vz: kit.flow.z * 0.6 })
      kit.bits.toss({ shape: 'star*', count: 5, x, y: y + 0.6, z, colors: [color], out: 5, up: 6, size: 0.5, life: 0.7, gravity: 8 })
      kit.wave(x, y, z, 5, color)
      kit.voice.say('star', { rate: semitone(melody(this.done + 1)) })
      if (!kit.car.airborne) kit.nudge(0, 2.6, 0)
      const news = this.count()
      if (news) return news
      this.#lit[at] = nextTile(this.#tiles, this.#lit, x, z, Math.random)
    }
    this.#point()
    return null
  }

  peek() {
    return this.#lit.map((i) => this.#tiles[i])
  }

  leave() {
    this.#lit.length = 0
    for (const sky of this.#skies) Object.assign(sky, { goal: 0, rate: QUICK })
    this.kit.world.physics.removeStatics(this.#walls)
    this.#walls = []
  }

  fade(dt: number) {
    this.#gone += dt
    this.#dance(dt, false)
    for (const sky of this.#skies) sky.goal = 0
    return this.#gone > 1.1 && this.#skies.every(({ weight }) => weight === 0)
  }

  shut() {
    for (const mark of this.#marks) mark?.free()
    this.#marks = []
    for (const sky of this.#skies) sky.drop()
    if (this.#walls.length) this.kit.world.physics.removeStatics(this.#walls)
    this.#walls = []
    super.shut()
  }
}
