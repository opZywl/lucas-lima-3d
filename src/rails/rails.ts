import { Color, Group, MathUtils, Vector3 } from 'three/webgpu'
import { rest } from '../core/rest'
import { uNight } from '../core/uniforms'
import { BEAM, Glow, HALO, POOL } from '../hunt/draw/glow'
import type { Vec } from '../physics/math'
import { PACE } from '../physics/pace'
import { Stage, loadMoulds } from '../shores/gear'
import type { Frame } from '../types'
import type { World } from '../world/world'
import { Boarding } from './boarding'
import { Breath, roofed } from './breath'
import { Gates, type Post } from './gates'
import { Lanterns } from './lanterns'
import { Line } from './line'
import { inside, outside } from './pose'
import { Run } from './run'
import { Signals, type Mast } from './signals'
import { Snore } from './snore'
import { LENGTH, TRAIN, WAIT, type Timetable } from './timetable'
import { CAST, ENGINE, EYE, FLAT, LAST, Train, type Mood, type RailPart } from './train'

const { clamp, damp } = MathUtils
const PLAY: readonly (readonly [RailPart, number])[] = [...CAST, ['boom', 2], ['signal', 12], ['mark', 1], ['zed', 3]]
const SOURCE = 'rails/train.bin'
const SIGHT = 420
const DETAIL = 150
const SHADE = 80
const GATES = 260
const PULL = 0.95
const AFAR = 45
const ENTRY = 84
const HUSH = 3
const SOON = 7
const AFIELD = 190
const BESIDE = 90
const TRAIN_GLOWS = 52
const LAMP = new Color('#ffd68a')
const WINDOW = new Color('#ff9d4d')
const TAIL = new Color('#ff3524')
const DAZE = 0.9
const HALT = { at: [242.827, 27.72, -93.139], yaw: 1.566 }
const SLEEPER = { at: [168.668, 30.998, -68.499], yaw: 2.67 }

export class Rails {
  readonly group = new Group()
  readonly line: Line
  readonly table: Timetable
  readonly run: Run
  readonly train: Train
  readonly breath: Breath
  readonly gates: Gates
  readonly boarding: Boarding
  readonly snore: Snore
  readonly signals: Signals
  readonly mood: Mood = { time: 0, speed: 0, push: 0, wait: true, call: 0, merry: 0, wave: 0, greet: 0, express: 0, night: 1, stare: false, gaze: null }
  #world: World
  #stage: Stage<RailPart>
  #lanterns: Lanterns
  #glow: Glow
  #daze = 0
  #salute = 0
  #expect = true
  #from = ''
  #whistles: number[]
  #rung = false
  #called = false
  #braked = false
  #stood = true
  #ear = new Vector3()
  #spot = new Vector3()
  #way = new Vector3()
  #detach: (() => void)[]

  static async create(world: World) {
    const moulds = await loadMoulds<RailPart>(world.engine.ctx.assets, SOURCE)
    const pause = rest()
    if (pause) await pause
    const stage = new Stage<RailPart>(moulds, PLAY, 'night train')
    const again = rest()
    if (again) await again
    return new Rails(world, stage)
  }

  private constructor(world: World, stage: Stage<RailPart>) {
    this.#world = world
    this.#stage = stage
    this.group.name = 'rails'
    const { physics, regions, engine } = world
    this.#lanterns = new Lanterns(regions.data.get('trilhos')?.instances)
    this.#glow = new Glow(TRAIN_GLOWS + this.#lanterns.spots.length)
    this.group.add(stage.mesh, this.#glow.mesh)
    this.line = new Line(engine.layout.rails[0].points)
    this.run = new Run(physics, world.vehicle, this.line)
    this.run.bumped = (at) => this.#jolt(at)
    this.table = this.run.table
    this.train = new Train(stage, this.line)
    this.breath = new Breath(this.train, this.line)
    this.breath.show = () => world.blast?.show ?? null
    this.gates = new Gates(stage, this.line, regions.points('gate').filter(({ region }) => region === 'trilhos') as unknown as Post[])
    this.gates.toll = (at) => this.breath.say('crossingBell', at, 0.9)
    const { at, yaw } = regions.points('stop').find(({ region }) => region === 'trilhos') ?? HALT
    this.boarding = new Boarding(world, this.run, this.train, this.breath, stage, this.line, { x: at[0], y: at[1], z: at[2], yaw })
    const bed = regions.points('snore').find(({ region }) => region === 'trilhos') ?? SLEEPER
    this.snore = new Snore(stage, this.breath, new Vector3(bed.at[0], bed.at[1], bed.at[2]), bed.yaw)
    this.signals = new Signals(stage, regions.points('signal').filter(({ region }) => region === 'trilhos') as unknown as Mast[])
    this.#whistles = regions.points('whistle').filter(({ region }) => region === 'trilhos').map((point) => Number(point.s))
    const { events } = engine.ctx
    this.#detach = [
      physics.attach({ before: (sim) => this.#step(sim / PACE), frame: (alpha) => this.run.blend(alpha) }),
      events.on('travel', ({ biome, to }) => {
        this.#expect = biome === 'mistico'
        this.#from = to ?? ''
      }),
      events.on('horn', () => this.#answer())
    ]
    stage.all()
  }

  get triangles() {
    return this.#stage.triangles
  }

  get s() {
    return this.run.s
  }

  #step(real: number) {
    this.run.awake = this.#world.started
    this.run.step(real)
  }

  #jolt({ x, y, z }: Vec) {
    const { rig, blast, audio, vehicle } = this.#world
    const high = y + 1.1
    const show = blast?.show
    this.#daze = DAZE
    rig.kick(vehicle.calm ? 0.2 : 0.7)
    show?.pop(x, high, z, 1.5, 0.3, 1.2)
    show?.stars(x, high, z, 11, 8.5, 0.42)
    audio.play('strike', { position: this.#ear.set(x, high, z), volume: 0.8 })
    this.breath.say('pop', this.#ear, 1, 0.8)
    this.breath.whistle(true)
  }

  #answer() {
    const { car } = this.#world.engine.ctx
    const { poses } = this.train
    let least = Infinity
    for (const { x, z } of poses) least = Math.min(least, Math.hypot(x - car.position.x, z - car.position.z))
    if (least > 55) return
    this.#salute = 2.6
    if (!this.table.waiting && !roofed(this.s)) this.breath.whistle(true)
  }

  #arrive() {
    const { engine, started } = this.#world
    if (!this.#expect || engine.blind || !started) return
    const { x, z } = engine.ctx.car.position
    const s = this.line.near(x, z)
    const { x: rx, z: rz } = this.line.at(s, this.#spot)
    const away = Math.hypot(rx - x, rz - z)
    if (away > AFIELD) return
    this.#expect = false
    if (this.#from && away < BESIDE) this.table.bring(s, SOON)
    else this.table.bring(ENTRY, HUSH)
    this.run.settle()
    this.#called = this.#rung = this.#braked = true
    this.gates.sense(this.table)
    this.gates.settle()
  }

  #feel(dt: number) {
    const { mood, table, breath } = this
    const { toss, pull } = this.run
    const { car } = this.#world.engine.ctx
    const pose = this.train.poses[ENGINE]
    const far = Math.hypot(pose.x - car.position.x, pose.z - car.position.z)
    this.#daze = Math.max(0, this.#daze - dt)
    this.#salute = Math.max(0, this.#salute - dt)
    mood.time += dt
    mood.speed = table.speed
    mood.push = damp(mood.push, clamp(pull / PULL, -1.3, 1), 8, dt)
    mood.wait = table.waiting
    mood.call = breath.call
    mood.express = damp(mood.express, table.express() && (!table.waiting || table.time > WAIT - 8) ? 1 : 0, 1.6, dt)
    mood.night = (uNight as unknown as { value: number }).value
    mood.gaze = far < 60 ? car.position : null
    mood.stare = this.#daze > DAZE - 0.45 || toss?.state === 'push'
    mood.wave = damp(mood.wave, this.#salute > 0 ? 1 : 0, 7, dt)
    mood.greet = damp(mood.greet, far < 26 ? 1 : 0, 4, dt)
    mood.merry = damp(mood.merry, this.#salute > 0 || (this.#daze > 0 && !mood.stare) ? 1 : far < 18 && mood.wait ? 0.55 : 0, 5, dt)
  }

  #speak(s: number) {
    const { table, line, breath, train } = this
    const { time, waiting, speed } = table
    for (const mark of this.#whistles) {
      const gone = line.ahead(mark, s)
      if (gone < speed * 0.12 + 0.05 && gone < 3) breath.whistle(mark > 560)
    }
    if (waiting) {
      if (!this.#stood) breath.sigh()
      if (time > WAIT - 6 && !this.#rung) this.#rung = this.breath.say('stationBell', train.at(FLAT, this.#spot.set(-5, 3, 0), this.#ear), 1) || time > WAIT - 5
      if (time > WAIT - 2.4 && !this.#called) this.#called = breath.whistle() || time > WAIT - 1
      if (time < WAIT - 8) this.#rung = this.#called = false
      this.#braked = false
    } else if (!this.#braked && speed < 8 && line.ahead(s, table.stop) < 30) {
      this.#braked = true
      breath.say('brakes', train.at(FLAT, this.#spot.set(0, 0.5, 0), this.#ear), 1)
    }
    this.#stood = waiting
  }

  #shine(away: number) {
    const { train, mood, line } = this
    const glow = this.#glow
    const front = train.poses[ENGINE]
    const way = this.#way.set(-Math.sin(front.yaw) * Math.cos(front.pitch), Math.sin(front.pitch), -Math.cos(front.yaw) * Math.cos(front.pitch))
    const power = (mood.wait ? 0.5 : 1) + mood.call * 0.9
    const { position } = this.#world.engine.ctx.camera
    const sight = this.#ear.subVectors(position, this.#spot.set(front.x, front.y + 2.5, front.z))
    const gap = sight.length()
    const facing = clamp(sight.dot(way) / gap, 0, 1) ** 4
    const beam = power * (1 - facing * 0.85)
    const halo = power * (1 - facing * 0.8 * (1 - clamp((gap - 16) / 70, 0, 1)))
    const { r, g, b } = LAMP
    for (let side = -1; side <= 1; side += 2) {
      this.#spot.copy(EYE)
      this.#spot.x *= side
      this.#spot.z -= 0.34
      const at = train.at(ENGINE, this.#spot, this.#ear)
      glow.add(HALO, at.x, at.y, at.z, 1.5 + mood.call * 0.8 + clamp(away / 130, 0, 1) * 1.7, r * halo, g * halo, b * halo)
      if (away > 260) continue
      const aside = side * 0.045
      glow.add(BEAM, at.x, at.y, at.z, 3.6, r * beam, g * beam, b * beam, way.x - way.z * aside, way.y - 0.07, way.z + way.x * aside, 24)
    }
    if (away > AFAR) this.#string(clamp((away - AFAR) / 70, 0, 1))
    if (away > SHADE * 2.4) return
    if (!roofed(this.s)) {
      const lit = line.at(this.s + 13, this.#ear, 0, 0.16)
      glow.add(POOL, lit.x, lit.y, lit.z, 3.4, r * power * 0.8, g * power * 0.8, b * power * 0.8)
    }
    for (let k = 0; k < 4; k++) {
      const at = train.at(FLAT, this.#spot.set(k & 1 ? 1.42 : -1.42, 2.4, k & 2 ? 4.54 : -4.54), this.#ear)
      glow.add(HALO, at.x, at.y, at.z, 0.85, r * 0.7, g * 0.6, b * 0.5)
    }
    const end = train.at(LAST, this.#spot.set(0, 3.08, 4.8), this.#ear)
    glow.add(HALO, end.x, end.y, end.z, 1.5, TAIL.r, TAIL.g, TAIL.b)
    const { ground } = this.#world.engine
    for (let car = 3; car < TRAIN.length; car++) {
      const pose = train.poses[car]
      for (let side = -1; side <= 1; side += 2) {
        const { x, z } = outside(pose, side * 4.1, 0, car === LAST ? -0.9 : 0, this.#ear)
        const floor = ground.height(x, z)
        if (Math.abs(floor - pose.y) > 1.3 || ground.water(x, z) > floor) continue
        glow.add(POOL, x, floor + 0.12, z, 3.1, WINDOW.r * 0.75, WINDOW.g * 0.75, WINDOW.b * 0.75)
      }
    }
  }

  #string(far: number) {
    const { train } = this
    const { position } = this.#world.engine.ctx.camera
    const size = 2 + far * 1.6
    for (let car = FLAT + 1; car < TRAIN.length; car++) {
      const side = inside(train.poses[car], position.x, position.y, position.z, this.#spot).x < 0 ? -1 : 1
      for (let k = -1; k <= 1; k++) {
        const { r, g, b } = train.tints[(car - FLAT - 1) * 2 + (k & 1)]
        const at = train.at(car, this.#spot.set(side * 1.7, 2.35, k * 2.9), this.#ear)
        const power = far * 0.6
        this.#glow.add(HALO, at.x, at.y, at.z, size, r * power, g * power, b * power)
      }
    }
  }

  #away(eye: Vector3) {
    let least = Infinity
    for (let k = 0; k <= 3; k++) {
      const { x, y, z } = this.line.at(this.s - (LENGTH * k) / 3, this.#spot)
      least = Math.min(least, Math.hypot(x - eye.x, y - eye.y, z - eye.z))
    }
    return least
  }

  update(frame: Frame) {
    const { dt: raw } = frame
    const world = this.#world
    const { camera, car } = world.engine.ctx
    const dt = world.paused ? 0 : Math.min(raw, 0.1)
    this.#arrive()
    const { train, table, breath, gates } = this
    const eye = camera.position
    const away = this.#away(eye)
    const glow = this.#glow
    glow.begin(eye)
    this.boarding.update(frame, dt, this.s, this.mood, glow)
    if (away > SIGHT) train.hide()
    else {
      train.stand(this.s, table.speed)
      this.#feel(dt)
      train.draw(this.s, this.mood, dt, away < DETAIL, eye)
      if (dt > 0) {
        this.#speak(this.s)
        breath.update(this.s, this.mood, dt, eye, away)
      }
      this.#shine(away)
    }
    if (Math.hypot(eye.x - gates.heart.x, eye.z - gates.heart.z) < GATES) {
      gates.sense(table)
      gates.update(dt, table.speed > 0.4, car.position, glow)
    } else gates.hide()
    this.snore.update(dt, this.s, eye)
    this.signals.update(dt, table, this.line, eye, glow)
    if (world.regions.ready.has('trilhos')) this.#lanterns.draw(eye, glow)
    this.boarding.look(dt, this.s)
    glow.end()
    this.#stage.flush(camera, SHADE)
  }

  dispose() {
    for (const stop of this.#detach) stop()
    this.boarding.dispose()
    this.run.dispose()
    this.#stage.dispose()
    this.#glow.dispose()
    this.group.removeFromParent()
  }
}
