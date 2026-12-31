import { Color, Euler, MathUtils, Matrix4, Vector3 } from 'three/webgpu'
import { toneOf } from '../blast/fx/ink'
import { HALO, POOL, type Glow } from '../hunt/draw/glow'
import type { Vec } from '../physics/math'
import type { Piece } from '../shores/gear'
import type { Frame, Prompt, Text } from '../types'
import type { World } from '../world/world'
import type { Breath } from './breath'
import { Card } from './card'
import { Journey, type Halt, type Phase } from './journey'
import type { Line } from './line'
import { middleOf } from './pose'
import type { Run } from './run'
import { SAYS } from './texts'
import { WAIT } from './timetable'
import { FLAT, type Mood, type RailStage, type Train } from './train'
import { RideView } from './view'

const { clamp, damp } = MathUtils
const ROUND = 2.7
const AWAY = 5
const HIGH = 1.8
const STILL = 1.1
const COUNT = 1
const DOORS = 0.7
const LAST = 1.4
const SIGHT = 130
const CALL = 14
const LONG = 20
const HOLD = 1
const GRAB = 0.3
const TIP = 7
const ROUNDTRIP = 600
const WONDER = 'nighttrain'
const LEAVE: Prompt = { id: 'rails', label: SAYS.leave }
const DIM = new Color('#8f7ad6')
const LIT = new Color('#9dffe0')
const MINT = toneOf('#9dffe0')
const LILAC = toneOf('#c9a8ff')
const flat = new Euler(0, 0, 0, 'YXZ')
const place = new Matrix4()

export class Boarding {
  journey: Journey | null = null
  joy = 0
  readonly view: RideView
  readonly card: Card
  readonly halt: Halt
  #world: World
  #run: Run
  #train: Train
  #breath: Breath
  #mark: Piece
  #count = 0
  #armed = true
  #offer: Prompt | null = null
  #label: Text | null = null
  #seconds = -1
  #hint: Text = SAYS.come(0)
  #held = 0
  #pulled = 0
  #free = false
  #aboard = 0
  #clicked = false
  #spark = 0
  #rings = 0
  #time = 0
  #light = 0
  #ear = new Vector3()
  #off: (() => void)[]

  constructor(world: World, run: Run, train: Train, breath: Breath, stage: RailStage, line: Line, halt: Halt) {
    this.#world = world
    this.#run = run
    this.#train = train
    this.#breath = breath
    this.halt = halt
    this.#mark = stage.take('mark')
    this.view = new RideView(world, train, line)
    breath.foresee = (sight) => this.view.forecast(sight)
    this.card = new Card(world.ui, line, run.table.stop - middleOf(FLAT))
    run.decked = () => this.board(true)
    this.#off = [world.input.on('interact', () => this.#press()), world.engine.ctx.events.on('horn', () => this.#touch || this.#ask(0))]
  }

  get riding() {
    return this.journey?.phase === 'sit'
  }

  get #touch() {
    return this.#world.ui.device === 'touch'
  }

  board(short = false) {
    const { vehicle, physics, engine } = this.#world
    if (this.journey || vehicle.ride || vehicle.wrecked) return false
    const { body } = vehicle
    const journey = new Journey(physics, vehicle, this.#run, this.halt, body.translation(), body.rotation(), short)
    if (!vehicle.carry(journey)) return false
    this.journey = journey
    journey.changed = (phase, at) => this.#turn(phase, at)
    this.#count = this.#held = this.#pulled = this.#aboard = 0
    this.#free = this.#clicked = this.#armed = false
    this.#charm(engine.ctx.car.position)
    this.view.start()
    return true
  }

  #charm({ x, y, z }: Vec) {
    this.#rings = 3
    this.#spark = 0
    this.#breath.say('spellFloat', this.#ear.set(x, y + 1, z), 1)
    this.#world.blast?.show?.ring(x, y + 0.08, z, 4.6, 0.7, MINT)
  }

  #press() {
    const world = this.#world
    if (!world.started || world.paused || world.input.mode !== 'drive') return
    if (this.journey) return this.#ask(0)
    if (!this.#offer) return
    const { table } = this.#run
    if (this.#ready()) {
      this.board()
      return
    }
    if (table.waiting || table.due(table.stop) < LONG) return
    this.#run.table.bring(table.stop, CALL)
    this.#run.settle()
    this.#breath.say('stationBell', this.#ear.set(this.halt.x, this.halt.y + 3, this.halt.z), 1)
  }

  #ask(side: number) {
    const { journey } = this
    if (journey?.phase !== 'sit' || this.#aboard < 1) return
    journey.want ||= side || (this.#run.table.waiting ? -1 : this.#world.vehicle.input.steer > 0.2 ? 1 : -1)
  }

  #turn(phase: Phase, at: Vec) {
    const { rig, audio, blast, ui, progress } = this.#world
    const show = blast?.show
    const { x, y, z } = at
    if (phase === 'sit') {
      this.#aboard = 0
      this.card.show()
      this.joy = 3
      show?.ring(x, y - 0.1, z, 3.4, 0.5, LILAC)
      audio.play('wood', { position: this.#ear.set(x, y, z), volume: 0.8 })
      rig.kick(0.12)
    } else if (phase === 'hop') {
      this.card.hide()
      this.view.stop()
      this.joy = 3
      audio.play('leap', { position: this.#ear.set(x, y, z), volume: 0.7 })
      show?.stars(x, y + 0.8, z, 7, 6, 0.34)
      this.#breath.whistle(true)
    } else if (phase === 'set') {
      this.card.hide()
      this.view.land(this.halt)
      this.#charm(at)
    } else if (phase === 'done') {
      if (this.view.on) {
        this.view.stop()
        this.joy = 4
        progress?.confetti(this.#ear.set(x, y + 1.6, z), 0.6)
        if ((this.journey?.gone ?? 0) > ROUNDTRIP) {
          const { events } = this.#world.engine.ctx
          const known = ui.achievements.ledger.value(WONDER) > 0
          events.emit('wonder', { id: WONDER })
          if (known) ui.toast(SAYS.lap, SAYS.lapHint, 'flag')
        }
      }
      this.journey = null
    }
  }

  #drop() {
    this.journey = null
    this.#run.held = false
    this.card.hide()
    this.view.quit()
  }

  #ready() {
    const { table } = this.#run
    return table.waiting && table.time > DOORS && (table.time < WAIT - LAST || this.#count > 0)
  }

  #keys(dt: number) {
    if (this.#world.input.mode !== 'drive') {
      this.#held = this.#pulled = 0
      this.#free = false
      return
    }
    const { throttle, brake, steer, handbrake } = this.#world.vehicle.input
    const pressed = throttle > 0.3 || brake > 0.3 || Math.abs(steer) > 0.5
    const pulled = Number(handbrake) > 0.5
    if (!pressed && !pulled) this.#free = true
    if (!this.#free) return
    this.#held = pressed ? this.#held + dt : 0
    this.#pulled = pulled ? this.#pulled + dt : 0
    if (this.#held > HOLD || this.#pulled > GRAB) this.#ask(Math.abs(steer) > 0.2 ? Math.sign(steer) : 0)
  }

  #propose(on: boolean, ready: boolean) {
    const { ui } = this.#world
    if (!on) {
      if (this.#offer) ui.prompt(null)
      this.#offer = null
      return
    }
    const { table } = this.#run
    const due = table.waiting ? WAIT - table.time + table.due(table.stop) : table.due(table.stop)
    const seconds = Math.ceil(due)
    let label: Text = SAYS.soon
    let hint: Text = this.#hint
    if (ready) {
      label = this.#armed ? SAYS.board : SAYS.again
      hint = this.#armed ? SAYS.boardHint : SAYS.againHint
      this.#seconds = -1
    } else if (seconds !== this.#seconds) {
      this.#seconds = seconds
      hint = this.#hint = due > LONG ? SAYS.come(seconds) : SAYS.near(seconds)
    }
    if (!ready && due > LONG) label = SAYS.call
    if (this.#offer && this.#label === label && this.#offer.hint === hint) return
    this.#label = label
    this.#offer = { id: 'rails', label, hint }
    ui.prompt(this.#offer)
  }

  #exit(on: boolean) {
    const offer = on ? LEAVE : null
    if (offer === this.#offer) return
    this.#offer = offer
    this.#world.ui.prompt(offer)
  }

  #wait(dt: number) {
    const world = this.#world
    const { vehicle, input } = world
    const { position, speed } = world.engine.ctx.car
    const { x, y, z } = this.halt
    const away = Math.hypot(position.x - x, position.z - z)
    if (away > AWAY) this.#armed = true
    const here = world.started && !world.paused && !vehicle.ride && !vehicle.wrecked && input.mode === 'drive'
    const on = here && away < ROUND && Math.abs(position.y - y) < HIGH
    const still = Math.abs(speed) < STILL
    const ready = this.#ready()
    this.#count = on && still && ready && this.#armed ? this.#count + dt : 0
    this.#run.held = this.#count > 0
    this.#propose(on && Math.abs(speed) < 6, ready)
    if (this.#count > COUNT) this.board()
    return ready
  }

  #sparkle(dt: number) {
    const { car } = this.#world.engine.ctx
    const show = this.#world.blast?.show
    const { x, y, z } = car.position
    this.#spark -= dt
    if (this.#spark > 0) return
    this.#spark = 0.05
    const turn = this.#time * 7.3
    show?.spark(x + Math.cos(turn) * 1.7, y + 0.2 + ((this.#time * 1.9) % 1.6), z + Math.sin(turn) * 1.7, 0.13)
    const age = this.journey?.time ?? 9
    if (this.#rings > 0 && age > (4 - this.#rings) * 0.28) {
      this.#rings--
      const { floor } = this.#under(x, y, z)
      show?.ring(x, floor + 0.1, z, 3.6 - this.#rings * 0.5, 0.6, this.#rings % 2 ? LILAC : MINT)
    }
  }

  #under(x: number, y: number, z: number) {
    const drop = this.#world.physics.raycast({ x, y: y + 0.4, z }, { x: 0, y: -1, z: 0 }, 6, 'solid')
    return { floor: drop ? drop.point.y : y }
  }

  update({ dt: raw }: Frame, dt: number, s: number, mood: Mood, glow: Glow) {
    const { vehicle, engine, audio, ui } = this.#world
    this.#time += dt
    this.joy = Math.max(0, this.joy - dt)
    const { journey } = this
    if (journey && vehicle.ride !== journey) this.#drop()
    const ready = this.journey ? false : this.#wait(raw)
    if (this.journey) {
      const { phase, time, want } = this.journey
      const touch = this.#touch
      if (phase === 'lift' || phase === 'set') this.#sparkle(dt)
      if (phase === 'sit') {
        this.#aboard += dt
        this.#keys(dt)
        if (!this.#clicked && time > 0.42) {
          this.#clicked = true
          audio.play('close', { position: engine.ctx.car.position, volume: 0.8, rate: 1.25 })
          audio.play('metal', { position: engine.ctx.car.position, volume: 0.35, rate: 1.5 })
        }
        const tip = want ? SAYS.wait : this.#aboard < TIP ? (touch ? SAYS.around : SAYS.off) : this.#run.table.express() ? SAYS.express : null
        this.card.update(s - middleOf(FLAT), tip)
      }
      this.#exit(touch && phase === 'sit' && !want && this.#aboard >= 1)
      if (phase === 'lift' || phase === 'set') {
        const { x, y, z } = engine.ctx.car.position
        glow.add(HALO, x, y + 0.8, z, 4.2, LILAC[0] * 0.5, LILAC[1] * 0.5, LILAC[2] * 0.5)
      }
    }
    this.#breath.soft = damp(this.#breath.soft, this.riding ? 1 : 0, 2, dt)
    this.#train.grip = damp(this.#train.grip, this.riding && this.#clicked ? 1 : 0, 13, dt)
    if (this.joy > 0) mood.merry = Math.max(mood.merry, Math.min(1, this.joy))
    this.#draw(dt, ready, glow)
  }

  #draw(dt: number, ready: boolean, glow: Glow) {
    const { camera } = this.#world.engine.ctx
    const { x, y, z, yaw } = this.halt
    if (Math.hypot(camera.position.x - x, camera.position.z - z) > SIGHT) {
      this.#mark.hide()
      return
    }
    const pulse = 0.5 + 0.5 * Math.sin(this.#time * (this.#count > 0 ? 16 : 3.4))
    this.#light = damp(this.#light, ready ? 1 : 0, 5, dt)
    const lit = this.#light
    const full = clamp(this.#count / COUNT, 0, 1)
    place.makeRotationFromEuler(flat.set(0, yaw + full * full * Math.PI, 0)).setPosition(x, y + 0.045, z)
    this.#mark.put(place)
    this.#mark.tint(lit > 0.5 ? LIT : DIM).glow(0.25 + lit * (1.1 + pulse * 0.9 + full))
    if (lit > 0.05) glow.add(POOL, x, y + 0.1, z, 3.5 + pulse * 0.4, LIT.r * lit * 0.8, LIT.g * lit * 0.8, LIT.b * lit * 0.8)
  }

  look(dt: number, s: number) {
    this.view.update(dt, s)
  }

  dispose() {
    for (const stop of this.#off) stop()
    this.card.dispose()
  }
}
