import * as THREE from 'three/webgpu'
import { magic } from '../../audio/magic.ts'
import { toneOf } from '../../blast/fx/ink.ts'
import type { Prompt, Text } from '../../types.ts'
import { clamp, ease } from '../../wings/math.ts'
import type { World } from '../../world/world.ts'
import { LEVEL } from '../stag/plan.ts'
import { SAYS } from '../texts.ts'
import { Circle } from './circle.ts'
import type { Eyrie } from './eyrie.ts'
import { Gaze } from './gaze.ts'
import { Lift, type Stage } from './lift.ts'

export type Dock = 'home' | 'ward'

const DOCKS: Record<Dock, { x: number; y: number; z: number; far: number }> = {
  home: { x: 266, y: 47.02, z: 153, far: 8.4 },
  ward: { x: 303.2, y: 31, z: 104.2, far: 8 }
}
const CARPET = 4.4
const HIGH = 1.5
const STILL = 1.1
const SLOW = 7
const WAIT = 2
const PULL = 0.3
const LOW = 6
const DUST = 95
const GUST = 5.4
const BLOW = 3.4
const REST = 50
const WONDER = 'griffinlift'
const GOLD = toneOf('#ffd36a')
const LILAC = toneOf('#b9a2ff')
const MIST = toneOf('#9fe4ff')
const DOWN = { x: 0, y: -1, z: 0 }

const from = { x: 0, y: 0, z: 0 }
const to = { x: 0, y: 0, z: 0 }
const tip = new Float32Array(3)

export class Ferry {
  readonly circle: Circle
  readonly gaze: Gaze
  lift: Lift | null = null
  #world: World
  #eyrie: Eyrie
  #count = 0
  #glow = 0
  #look = 0
  #clear = false
  #dock: Dock | null = null
  #offer: Prompt | null = null
  #label: Text | null = null
  #pulled = 0
  #free = false
  #spark = 0
  #ripple = 0
  #off: () => void

  constructor(world: World, eyrie: Eyrie, home: THREE.Object3D) {
    this.#world = world
    this.#eyrie = eyrie
    this.circle = new Circle(eyrie.signs, home)
    this.gaze = new Gaze(world)
    this.#off = world.input.on('interact', () => this.#press())
  }

  #press() {
    const { started, paused, input } = this.#world
    if (!started || paused || input.mode !== 'drive' || !this.#offer) return
    if (this.lift) this.lift.letGo()
    else if (this.#dock) this.board(this.#dock)
  }

  honk() {
    const { lift } = this
    if (!lift) return false
    if (!lift.letGo() && lift.stage === 'fly') this.#eyrie.griffin.sing()
    return true
  }

  #propose(label: Text | null, hint?: Text) {
    if (this.#label === label) return
    this.#label = label
    this.#offer = label ? { id: 'griffin', label, hint } : null
    this.#world.ui.prompt(this.#offer)
  }

  #reach(dt: number): Dock | null {
    const { griffin } = this.#eyrie
    const { engine, physics, regions } = this.#world
    const { x, y, z } = engine.ctx.car.position
    const place = griffin.place
    if (griffin.aloft || griffin.act === 'settle' || place === 'gate') return null
    const dock = DOCKS[place]
    if (Math.abs(y - dock.y) > HIGH || (x - dock.x) ** 2 + (z - dock.z) ** 2 > dock.far ** 2) return null
    this.#look -= dt
    if (this.#look > 0) return this.#clear ? place : null
    this.#look = 0.25
    from.x = x
    from.z = z
    to.x = dock.x
    to.z = dock.z
    from.y = to.y = y + 1.3
    this.#clear = physics.clearance(from, to, 'camera') >= 1 && !regions.points('carpet').some(({ at }) => Math.abs(at[1] - y) < 3 && (at[0] - x) ** 2 + (at[2] - z) ** 2 < CARPET ** 2)
    return this.#clear ? place : null
  }

  #wait(dt: number, calm: boolean) {
    const { started, paused, vehicle, input, engine, ui } = this.#world
    const { position, speed, afloat } = engine.ctx.car
    const here = started && !paused && !vehicle.ride && !vehicle.wrecked && input.mode === 'drive' && !afloat
    const pace = Math.abs(speed)
    const dock = here ? this.#reach(dt) : null
    this.#dock = dock && pace < SLOW ? dock : null
    this.#count = dock && pace < STILL ? this.#count + dt : Math.max(0, this.#count - dt * 2)
    if (this.#count > 0.3 && this.#eyrie.griffin.act === 'sleep') this.#eyrie.griffin.begin('wake')
    if (this.#dock) this.#propose(SAYS.lift, ui.device === 'touch' ? undefined : SAYS.still)
    else this.#propose(null)
    this.#glow += ((this.#dock ? 0.45 : 0) - this.#glow) * Math.min(1, dt * 4)
    const share = clamp(this.#count / WAIT, 0, 1)
    this.circle.show(position.x, position.y, position.z, share, this.#glow * (1 + share * 0.9), calm ? 0 : 1)
    if (dock && this.#count > WAIT) this.board(dock)
  }

  board(dock: Dock) {
    const { vehicle, physics, blast, engine } = this.#world
    const { griffin } = this.#eyrie
    if (this.lift || vehicle.ride || vehicle.wrecked || griffin.aloft) return false
    const { x, y, z } = griffin.trip.spot('drop')
    from.x = x
    from.y = y + 1
    from.z = z
    const hit = physics.cast(from, DOWN, 6, 'solid')
    const lift = new Lift(griffin, dock, hit ? from.y - hit.distance : DOCKS.ward.y, vehicle.body.translation(), vehicle.body.rotation())
    if (!vehicle.carry(lift)) return false
    this.lift = lift
    this.#count = this.#pulled = this.#spark = this.#ripple = 0
    this.#free = false
    this.#eyrie.riding = true
    lift.changed = (stage) => this.#turn(stage)
    this.gaze.start(dock)
    const { position } = engine.ctx.car
    magic.play('griffinRoar', { position: griffin.here, volume: 0.9 })
    magic.play('spellFloat', { position, volume: 0.8 })
    blast?.show.ring(position.x, position.y + 0.1, position.z, 6.5, 0.9, GOLD)
    return true
  }

  #turn(stage: Stage) {
    const { lift } = this
    const { engine, blast, progress, rig } = this.#world
    if (!lift) return
    const { x, y, z } = lift.seat
    const show = blast?.show
    if (stage === 'fly') {
      rig.kick(0.12)
      show?.ring(x, y - 0.4, z, 7, 0.8, GOLD)
      show?.stars(x, y + 1.4, z, 10, 6, 0.34)
    } else if (stage === 'set') {
      rig.kick(0.16)
      show?.crown(x, y - 0.1, z, 12, 5, 0.7, LILAC)
      show?.ring(x, y, z, 6.5, 0.8, GOLD)
      magic.play('wingBeat', { position: lift.seat, volume: 1, rate: 0.85 })
    } else if (stage === 'done') {
      this.gaze.stop()
      if (lift.dropped) magic.play('griffinCry', { position: lift.seat, volume: 0.9 })
      else {
        progress?.confetti(engine.ctx.car.position, 0.6)
        engine.ctx.events.emit('wonder', { id: WONDER })
      }
    }
  }

  #keys(dt: number, lift: Lift) {
    const { vehicle, input } = this.#world
    const pulled = input.mode === 'drive' && Number(vehicle.input.handbrake) > 0.5
    if (!pulled) this.#free = true
    this.#pulled = pulled && this.#free ? this.#pulled + dt : 0
    if (this.#pulled > PULL && lift.letGo()) this.#pulled = 0
  }

  #fly(dt: number, lift: Lift, calm: boolean) {
    const { trip } = lift.griffin
    const { ui } = this.#world
    this.#keys(dt, lift)
    if (lift.open) this.#propose(SAYS.jump, ui.device === 'touch' ? undefined : SAYS.hint)
    else this.#propose(null)
    const { x, y, z } = lift.seat
    if (lift.stage === 'charm') {
      const dock = DOCKS[lift.from]
      this.#glow += (1 - ease(0.1, 1.3, lift.dock) - this.#glow) * Math.min(1, dt * 5)
      this.circle.show(x, dock.y, z, 1, this.#glow, calm ? 0 : 1)
    } else {
      const { end } = trip
      const near = lift.stage === 'done' ? 0 : 1 - ease(9, 34, trip.left)
      this.#glow += (near - this.#glow) * Math.min(1, dt * 4)
      this.circle.show(end.x, DOCKS.ward.y, end.z, 1, trip.left < 40 ? this.#glow : 0, calm ? 0 : 1)
    }
    this.#ripple -= dt
    if (this.#ripple > 0 || y - LEVEL > LOW || lift.stage !== 'fly') return
    this.#ripple = 0.16
    const show = this.#world.blast?.show
    const close = 1 - clamp((y - LEVEL) / LOW, 0, 1)
    show?.ring(x, LEVEL + 0.05, z, 2.4 + close * 3, 1.1, MIST)
    if (y - LEVEL < 0.7) show?.crown(x, LEVEL, z, 5, 4 + trip.speed * 0.12, 0.6, MIST)
  }

  #dust(dt: number) {
    const { griffin, nudge } = this.#eyrie
    this.#spark -= dt
    if (this.#spark > 0 || griffin.act !== 'sky' || griffin.trip.speed < 6) return
    const { x, y, z } = this.#world.engine.ctx.camera.position
    const { here } = griffin
    if ((here.x - x) ** 2 + (here.y - y) ** 2 + (here.z - z) ** 2 > DUST * DUST) return
    this.#spark = 0.05
    const show = this.#world.blast?.show
    const side = Math.random() < 0.5 ? 0 : 1
    griffin.tip(side, tip)
    show?.spark(tip[0] + nudge.x, tip[1] + nudge.y, tip[2] + nudge.z, 0.16)
  }

  #blow(dt: number) {
    const { griffin } = this.#eyrie
    const { trip } = griffin
    if (griffin.act !== 'sky' || trip.to !== 'ward' || trip.left > 18 || this.#world.vehicle.ride) return
    const { car } = this.#world.engine.ctx
    const { end } = trip
    const dx = car.position.x - end.x
    const dz = car.position.z - end.z
    const far = Math.sqrt(dx * dx + dz * dz)
    if (far > GUST || Math.abs(car.position.y - end.y) > HIGH) return
    const { body } = this.#world.vehicle
    const velocity = body.linvel()
    const [ax, az] = far > 0.1 ? [dx / far, dz / far] : [Math.sin(end.yaw), Math.cos(end.yaw)]
    const lack = BLOW - (velocity.x * ax + velocity.z * az)
    if (lack <= 0) return
    const push = Math.min(lack, 9 * dt)
    velocity.x += ax * push
    velocity.z += az * push
    body.setLinvel(velocity, true)
  }

  update(dt: number, calm: boolean) {
    const { lift } = this
    const { vehicle, paused, engine } = this.#world
    const { nudge } = this.#eyrie
    nudge.x = nudge.y = nudge.z = 0
    if (!paused) {
      this.#dust(dt)
      this.#blow(dt)
    }
    if (!lift) {
      this.#wait(dt, calm)
      return
    }
    if (vehicle.ride !== lift) {
      if (lift.stage !== 'done') {
        lift.cancel()
        this.gaze.stop(true)
      }
      this.#propose(null)
      this.#eyrie.riding = false
      this.#eyrie.day.rest = REST
      this.lift = null
      return
    }
    lift.calm = calm
    const { position } = engine.ctx.car
    nudge.x = clamp(position.x - lift.seat.x, -1, 1)
    nudge.y = clamp(position.y - lift.seat.y, -1, 1)
    nudge.z = clamp(position.z - lift.seat.z, -1, 1)
    this.#fly(paused ? 0 : dt, lift, calm)
    this.gaze.update(paused ? 0 : dt, lift)
  }

  dispose() {
    this.#off()
    this.gaze.stop(true)
    this.circle.mesh.geometry.dispose()
    ;(this.circle.mesh.material as THREE.Material).dispose()
    this.circle.mesh.removeFromParent()
  }
}
