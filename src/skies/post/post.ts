import { Quaternion, Vector3, type Group } from 'three/webgpu'
import { shell, type Shape3 } from '../../happenings/rules/shells.ts'
import { Sparks } from '../../happenings/sparks.ts'
import type { Tone } from '../../happenings/tones.ts'
import type { Prompt } from '../../types.ts'
import type { World } from '../../world/world.ts'
import { wrapAngle } from '../../wings/math.ts'
import type { Stage } from '../draw/stage.ts'
import type { Scene } from '../owls/roost.ts'
import { SAYS } from '../texts.ts'
import { plan, span } from '../ways.ts'
import { Courier } from './courier.ts'
import { FALL, Letter, OPENING } from './letter.ts'
import { Pile } from './pile.ts'
import { RAYS, WINDS, rayOf, wind } from './rays.ts'

const PROMPT: Prompt = { id: 'letter', label: SAYS.letter, hint: SAYS.letterHint }
const FIRST = 7
const REST = { least: 38, more: 34 }
const PATIENCE = 60
const HOME = 62
const GONE = 150
const READING = 7.5
const STOPPED = { near: 4.4, pace: 0.7, hold: 0.9 }
const QUICK = 15
const LANDING = 0.3
const STAY = 10.5
const LOOK = 0.25
const UP = new Vector3(0, 1, 0)
const FLAT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2)
const GOLD: readonly Tone[] = [[1, 0.78, 0.28], [1, 0.95, 0.75], [1, 0.45, 0.62], [0.55, 0.95, 0.85]]

export class Post {
  readonly courier: Courier
  readonly letter: Letter
  readonly sparks = new Sparks(84)
  readonly spots = plan.letters ?? []
  readonly pile = new Pile()
  waiting = FIRST
  unread = 0
  spot = -1
  home = false
  #world: World
  #errand: 'bring' | 'fetch' = 'bring'
  #step = 0
  #still = 0
  #look = 0
  #said = false
  #shown = false
  #was: Letter['mood'] = 'none'
  #off: () => void

  constructor(world: World, stage: Stage, group: Group) {
    this.#world = world
    this.courier = new Courier(stage)
    this.letter = new Letter(stage)
    group.add(this.sparks.mesh)
    this.#off = world.input.on('interact', () => {
      if (this.#shown) this.open()
    })
  }

  welcome() {
    if (!this.courier.out && !this.letter.out) this.waiting = Math.min(this.waiting, FIRST)
  }

  horn(x: number, y: number, z: number) {
    const { courier, letter } = this
    if (courier.mood === 'stand' && span(courier.owl.x - x, courier.owl.y - y, courier.owl.z - z) < 24) courier.owl.play('puff')
    if (span(letter.x - x, letter.z - z) < 14) letter.jolt(3)
  }

  boom(x: number, y: number, z: number) {
    const { courier, letter } = this
    if (courier.mood === 'stand' && span(courier.owl.x - x, courier.owl.y - y, courier.owl.z - z) < 48) this.#leave()
    if (span(letter.x - x, letter.z - z) < 40) letter.jolt(6)
  }

  #ray(mask: number, yaw: number) {
    let best = -1
    let least = Infinity
    for (let k = 0; k < RAYS; k++) {
      if (!((mask >>> k) & 1)) continue
      const swing = Math.abs(wrapAngle(wind(k) - yaw)) + (k < WINDS ? 0 : 0.3)
      if (swing >= least) continue
      least = swing
      best = k
    }
    return best
  }

  choose(scene: Scene) {
    const { car, eye, pace } = scene
    const long = span(car.x - eye.x, car.z - eye.z) || 1
    const fx = (car.x - eye.x) / long
    const fz = (car.z - eye.z) / long
    const wanted = 21 + pace * 4.2
    let best = -1
    let least = 60
    for (let i = 0; i < this.spots.length; i++) {
      const spot = this.spots[i]
      const dx = spot[0] - car.x
      const dz = spot[2] - car.z
      const away = span(dx, dz)
      if (away < 10 + pace * 3 || away > 46 + pace * 3 || Math.abs(spot[1] - car.y) > 8) continue
      const ahead = (dx * fx + dz * fz) / away
      if (ahead < 0.35) continue
      const score = Math.abs(away - wanted) + (1 - ahead) * 40 + (i === this.spot ? 22 : 0) + (this.#world.game.guide.nearest(spot[0], spot[1], spot[2]) < 0 ? 0 : 99)
      if (score >= least) continue
      least = score
      best = i
    }
    return best
  }

  send(i: number, scene: Scene, errand: 'bring' | 'fetch' = 'bring') {
    const spot = this.spots[i]
    const { car } = scene
    const from = this.#ray(spot[6], Math.atan2(spot[0] - car.x, spot[2] - car.z))
    if (from < 0) return
    this.spot = i
    this.#errand = errand
    this.#step = 0
    this.courier.come(rayOf(spot, from).reverse(), spot, wind(from) + Math.PI, errand === 'bring')
  }

  #leave() {
    const { car } = this.#world.engine.ctx
    const spot = this.spots[this.spot]
    const to = this.#ray(spot[6], Math.atan2(car.position.x - spot[0], car.position.z - spot[2]))
    const stand = [spot[3], spot[4], spot[5]]
    this.courier.go(rayOf(stand, to), wind(to))
  }

  #free() {
    const { started, paused, input, vehicle, ui } = this.#world
    return started && !paused && input.mode === 'drive' && !vehicle.ride && !vehicle.wrecked && !ui.modal
  }

  #glance(dt: number, scene: Scene) {
    this.#look -= dt
    if (this.#look > 0) return
    this.#look = LOOK
    const { car } = scene
    this.home = false
    for (const spot of this.spots) if (span(spot[0] - car.x, spot[2] - car.z) < HOME) this.home = true
  }

  #burst(shape: Shape3, reach: number, size: number, lift = 0, facing?: Quaternion) {
    const { letter } = this
    this.sparks.burst(letter.x, letter.heart + lift, letter.z, shape, { reach, life: 1.1, size, colors: GOLD, facing })
  }

  #offer(scene: Scene) {
    const { ui, game } = this.#world
    const { x, y, z } = scene.car
    const { letter } = this
    const show = letter.mood === 'wait' && letter.away < READING && scene.pace < 8 && Math.abs(y - letter.y) < 4 && this.#free() && game.guide.nearest(x, y, z) < 0
    if (show === this.#shown) return
    this.#shown = show
    if (show) ui.prompt(PROMPT)
    else if (game.guide.nearest(x, y, z) < 0) ui.prompt(null)
  }

  open() {
    const { letter } = this
    if (letter.mood !== 'wait') return
    letter.open()
    this.#said = false
  }

  #read() {
    const { events } = this.#world.engine.ctx
    const index = this.pile.take(this.#world.ui.portfolio.projects.length)
    this.letter.read()
    this.waiting = REST.least + Math.random() * REST.more
    if (index >= 0 && this.#free()) events.emit('panel', { request: { kind: 'project', index } })
  }

  #errands(scene: Scene) {
    const { courier, letter } = this
    const { owl } = courier
    if (courier.mood === 'land' && courier.dropped && this.#errand === 'bring' && !letter.out && this.#step === 0) {
      const spot = this.spots[this.spot]
      letter.drop(spot, owl.x - Math.sin(owl.yaw) * 0.7, owl.y - 0.1, owl.z - Math.cos(owl.yaw) * 0.7, owl.yaw)
      this.unread = 0
      this.#said = false
      this.#step = 1
    }
    if (courier.mood !== 'stand') return
    const { age } = courier
    const near = span(scene.car.x - owl.x, scene.car.z - owl.z)
    if (near < 4.6 && scene.pace > 4) return this.#leave()
    if (this.#errand === 'fetch' && letter.mood === 'wait') {
      if (this.#step === 0 && age > 0.35) {
        this.#step = 1
        owl.play('huff')
        scene.say('hoot', { position: owl, volume: 0.9, rate: 0.78 })
      }
      if (this.#step === 1 && age > 2.3) {
        this.#step = 2
        letter.taken(owl.x - Math.sin(owl.yaw) * 0.6, owl.y + 0.55, owl.z - Math.cos(owl.yaw) * 0.6)
        scene.say('pageTurn', { position: letter, volume: 0.6 })
      }
      return
    }
    if (this.#errand === 'fetch') {
      if (this.#step === 2 && letter.mood === 'none') {
        this.#step = 3
        owl.letter = true
        this.waiting = REST.least
      }
      if (age > 3.6 || this.#step < 2) this.#leave()
      return
    }
    if (this.#step === 1 && age > 0.3) {
      this.#step = 2
      owl.play('hoot')
      scene.say('hoot', { position: owl, volume: 1 })
    } else if (this.#step === 2 && age > 2) {
      this.#step = 3
      owl.play('salute')
    } else if (this.#step === 3 && age > 6) {
      this.#step = 4
      owl.play('tilt')
    }
    if (age > STAY || (letter.mood === 'leave' && age > 1)) this.#leave()
  }

  update(dt: number, scene: Scene) {
    const { courier, letter } = this
    const { car, eye, pace, calm } = scene
    this.#glance(dt, scene)
    if (!courier.out && !letter.out && this.home && this.spots.length && this.#free() && !this.#world.happenings?.active) {
      this.waiting -= dt
      if (this.waiting <= 0 && pace < QUICK) {
        const spot = this.choose(scene)
        if (spot >= 0) this.send(spot, scene)
        else this.waiting = 1.2
      }
    }
    courier.update(dt, scene)
    this.#errands(scene)
    letter.update(dt, car, eye, pace, calm)
    const { mood } = letter
    if (mood === 'fall' && !this.#said && letter.age > FALL - LANDING) {
      this.#said = true
      scene.say('letter', { position: letter, volume: 1 })
    }
    if (mood === 'wait') {
      if (this.#was === 'fall' && !calm) this.#burst(shell('ring', 22), 1.6, 0.1, -0.7, FLAT)
      this.unread += dt
      if (letter.away < 1.9 && pace > 4) letter.jolt(0.9 + pace * 0.05)
      this.#still = letter.away < STOPPED.near && pace < STOPPED.pace && this.#free() ? this.#still + dt : 0
      if (this.#still > STOPPED.hold && this.#shown) this.open()
      if (this.unread > PATIENCE && !courier.out && this.#free()) this.send(this.spot, scene, 'fetch')
      if (letter.away > GONE) {
        letter.hide()
        courier.vanish()
        this.waiting = FIRST
      }
    }
    if (mood === 'open') {
      if (!this.#said && letter.age > 0.12) {
        this.#said = true
        scene.say('pageTurn', { position: letter })
        if (!calm) this.#burst(shell('braces', 38), 1.9, 0.12, 0.6, new Quaternion().setFromAxisAngle(UP, Math.atan2(eye.x - letter.x, eye.z - letter.z)))
      }
      if (letter.age > OPENING) this.#read()
    } else if (mood === 'read' && !this.#world.ui.modal && letter.age > 0) {
      letter.leave()
      if (!calm) this.#burst(shell('globe', 30), 2.4, 0.11)
    }
    this.#was = mood
    this.#offer(scene)
    this.sparks.step(dt)
  }

  paint(stage: Stage) {
    this.courier.paint(stage)
    this.letter.paint(stage)
  }

  dispose() {
    this.#off()
    this.sparks.mesh.removeFromParent()
  }
}
