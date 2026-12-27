import type { Player } from '../draw/troupe.ts'
import { BEAM, HALO, POOL } from '../draw/glow.ts'
import { TAU, clamp, ease, facing, swept, wrap } from '../maths.ts'
import type { Flock } from '../pact.ts'
import type { Gear, Rider } from '../sea/barge.ts'
import type { Keg, Shelf } from '../show/kegs.ts'
import type { Anchor, Pen } from '../show/pens.ts'
import { Topple } from '../show/topple.ts'
import { Crowdlet, type Folk, type Yard } from './folk.ts'
import { CAMP, SIGNS } from './site.ts'
import { Traps } from './traps.ts'

const FAR = 460
const NEAR = 260
const BREAK = 5.5
const LOOK = 0.17
const TRUCE = 180
const HOME = 110
const AWAY = 24
const LAMP = [1, 0.62, 0.22] as const
const FIRE = [1.5, 0.62, 0.14] as const
const PENS = [['cageA', 'cub', 1], ['cageB', 'cub', 1], ['cageC', 'cub', 1], ['cageD', 'brasa', 1]] as const
const TRAPS = [['trapA', 4.1], ['trapB', 3.9], ['trapC', 4.3]] as const

interface Wall {
  readonly bone: number
  readonly x: number
  readonly z: number
  readonly ax: number
  readonly az: number
  readonly half: number
  readonly y: number
  readonly fall: Topple
  solid: number[]
}

export class Camp {
  readonly player: Player
  readonly tower: Player
  readonly signs: { readonly player: Player; readonly yaw: number; readonly fall: Topple }[] = []
  readonly flag: Player
  readonly flames: Player[] = []
  readonly walls: Wall[] = []
  readonly pens: Pen[] = []
  readonly kegs: Keg[] = []
  readonly traps: Traps
  readonly folk: Crowdlet
  truce = 0
  away = Infinity
  readonly #gear: Gear
  readonly #tower = new Topple(1.46, 5.4)
  readonly #lookout: Folk
  readonly #anchor = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, vx: 0, vz: 0, there: true }
  readonly #spot = { x: 0, y: 0, z: 0 }
  readonly #turned = { pitch: 0, yaw: 0, roll: 0 }
  #sweep = 0
  readonly #quat = { x: 0, y: 0, z: 0, w: 1 }
  #legs: number[] = []
  #lost = 0
  #raised = 0
  #puff = 0
  #wreck = 0
  #near = false
  #called = false

  constructor(gear: Gear, freed: (x: number, y: number, z: number) => void) {
    this.#gear = gear
    const { troupe, pens, kegs, crew, fx, random, world } = gear
    const { ground } = world.engine.ctx
    this.player = troupe.cast('camp', 'patrol1', { far: FAR, fine: 90 })
    this.player.at(CAMP.x, CAMP.level, CAMP.z, 0)
    this.player.aim()
    const { marks, bones } = this.player.model
    bones.forEach(([name], i) => {
      if (!name.startsWith('wall')) return
      const [x0, z0, x1, z1] = marks[name]
      const long = Math.hypot(x1 - x0, z1 - z0)
      const x = CAMP.x + (x0 + x1) / 2
      const z = CAMP.z + (z0 + z1) / 2
      this.walls.push({ bone: i * 8, x, z, ax: (x1 - x0) / long, az: (z1 - z0) / long, half: long / 2, y: ground.height(x, z), fall: new Topple(1.4, 11), solid: [] })
    })
    const spot = (name: string) => this.player.point(marks[name][0], marks[name][1], marks[name][2], this.#spot)
    const tower = spot('watch')
    this.tower = troupe.cast('watch', 'patrol1', { far: 520, fine: 80 })
    this.tower.at(tower.x, tower.y, tower.z, marks.watch[3])
    for (const { x, z, yaw } of SIGNS) {
      const player = troupe.cast('sign', 'patrol1', { far: 220, fine: 50 })
      player.at(x, ground.height(x, z), z, yaw)
      this.signs.push({ player, yaw, fall: new Topple(1.4, 8) })
    }
    const flag = spot('flag')
    this.flag = troupe.cast('truce', 'patrol0', { far: 420, fine: 90 })
    this.flag.at(flag.x, flag.y + 1, flag.z, 0.6)
    this.flag.hidden = true
    for (let i = 0; i < 3; i++) this.flames.push(troupe.cast('flame', 'fire', { far: 300, fine: 40 }))
    for (const [name, kin, size] of PENS) this.pens.push(pens.add({ id: `camp-${name.slice(-1).toLowerCase()}`, kin, size, coat: 'patrol1', anchor: () => this.#hold(name) }))
    const shelf: Shelf = { solid: (x, z) => ground.height(x, z), water: () => -1e3 }
    for (let i = 0; i < 6; i++) {
      const at = spot(`drum${i}`)
      this.kegs.push(kegs.add({ x: at.x, y: ground.height(at.x, at.z), z: at.z, yaw: i * 1.3 }, 'patrol1', shelf))
    }
    this.traps = new Traps(troupe, fx, (net, x, y, z) => gear.caught(net, x, y, z))
    for (const [name, half] of TRAPS) {
      const at = spot(name)
      this.traps.add(at.x, at.y, at.z, marks[name][3], half, ground.height(at.x, at.z))
    }
    const fire = spot('fire')
    const posts = [{ x: fire.x, z: fire.z, r: 1.5 }, { x: tower.x, z: tower.z, r: 1.7 }]
    for (const [name] of PENS) {
      const at = spot(name)
      posts.push({ x: at.x, z: at.z, r: 1.7 })
    }
    const yard: Yard = { x: CAMP.x, z: CAMP.z, radius: CAMP.radius, posts, ground: (x, z) => ground.height(x, z) }
    this.folk = new Crowdlet(crew, fx, random, yard, freed)
    this.folk.add('cook', CAMP.x + 1.2, CAMP.z + 1.6, facing(-1.2, -1.6), 'work')
    this.folk.add('catcher', CAMP.x - 6, CAMP.z + 3, 0, 'chase')
    this.folk.add('catcher', CAMP.x - 7, CAMP.z + 1, 0, 'chase')
    this.#lookout = this.folk.add('lookout', tower.x, tower.z, 0, 'stand')
    this.#build()
  }

  meet(flock: Flock) {
    this.folk.meet(flock)
  }

  #build() {
    const { physics } = this.#gear.world
    for (const wall of this.walls) {
      wall.fall.reset()
      if (!wall.solid.length) wall.solid = physics.addStatics([{ shape: 'box', at: [wall.x, wall.y + 1, wall.z], half: [wall.half, 1.25, 0.28], yaw: Math.atan2(-wall.az, wall.ax), surface: 'wood' } as any])
    }
    if (!this.#legs.length) this.#legs = physics.addStatics([{ shape: 'box', at: [this.tower.x, this.tower.y + 2.6, this.tower.z], half: [0.95, 2.8, 0.95], yaw: this.tower.yaw, surface: 'wood' } as any])
  }

  #hold(mark: string): Anchor {
    const [x, y, z, yaw] = this.player.model.marks[mark]
    const anchor = this.#anchor
    anchor.x = CAMP.x + x
    anchor.y = CAMP.level + y
    anchor.z = CAMP.z + z
    anchor.yaw = yaw
    anchor.there = this.away < FAR
    return anchor
  }

  get open() {
    let count = 0
    for (const pen of this.pens) if (pen.open) count++
    return count
  }

  step(dt: number, time: number, car: Rider, eye: { x: number; y: number; z: number }) {
    this.away = Math.hypot(eye.x - CAMP.x, eye.z - CAMP.z)
    const far = Math.hypot(car.x - CAMP.x, car.z - CAMP.z)
    const near = this.away < NEAR
    if (this.away < FAR) this.#show(dt, time)
    if (near) {
      if (far < 55) this.#crash(car)
      this.#fall(dt)
      this.traps.step(dt, time, car)
      this.#watchman(dt, time, car, far)
      this.folk.step(dt, time, car)
    } else if (this.#near) this.folk.sleep()
    this.#near = near
    this.#surrender(dt)
    this.#mend(dt, far)
  }

  #show(dt: number, time: number) {
    const { glow, fx, random } = this.#gear
    const { player } = this
    const { fire } = player.model.marks
    const x = CAMP.x + fire[0]
    const y = CAMP.level + fire[1]
    const z = CAMP.z + fire[2]
    const lick = Math.sin(time * 9.3) * 0.5 + Math.sin(time * 14.1) * 0.5
    this.flames.forEach((flame, i) => {
      const a = i * 2.1
      flame.at(x + Math.cos(a) * 0.3, y - 0.1, z + Math.sin(a) * 0.3, time * 0.7 + a, 0, 0)
      flame.scale = (i ? 0.75 : 1.05) + Math.sin(time * (8 + i) + i * 2) * 0.1
      flame.turn(flame.bone('tip'), Math.sin(time * 7 + a) * 0.3, 0, Math.cos(time * 8 + a) * 0.3)
    })
    glow.add(HALO, x, y + 0.8, z, 4.2 + lick * 0.25, ...FIRE)
    if (this.away < 200) glow.add(POOL, x, y + 0.32, z, 5.4 + lick * 0.3, FIRE[0] * 0.6, FIRE[1] * 0.6, FIRE[2] * 0.6)
    this.#puff -= dt
    if (this.#puff < 0 && this.away < 220) {
      this.#puff = 0.32 + random() * 0.3
      fx.puff('smoke', x, y + 2.4, z, 0.6 + random() * 0.4, 2.6, 0.5, 1.9, 0.2)
      if (random() < 0.7) fx.ember(x + random() - 0.5, y + 1, z + random() - 0.5, random() - 0.5, 2.6, random() - 0.5)
    }
    for (const { player, fall } of this.signs) {
      if (fall.state !== 'up') continue
      const at = player.point(...(player.model.marks.lamp.slice(0, 3) as [number, number, number]), this.#spot)
      glow.add(HALO, at.x, at.y, at.z, 1.5, ...LAMP)
      if (this.away < 200) glow.add(POOL, at.x, player.y + 0.4, at.z - 0.6, 2.2, LAMP[0] * 0.6, LAMP[1] * 0.6, LAMP[2] * 0.6)
    }
    if (this.#tower.state !== 'up') return
    const [lx, ly, lz] = this.tower.model.marks.nestLamp
    const at = this.tower.point(lx, ly, lz, this.#spot)
    const turn = this.#sweep
    const reach = 46
    glow.add(HALO, at.x, at.y, at.z, 1.8, ...LAMP)
    glow.add(BEAM, at.x, at.y, at.z, 5, LAMP[0], LAMP[1] * 1.15, LAMP[2] * 1.7, -Math.sin(turn), -0.13, -Math.cos(turn), reach)
  }

  #watchman(dt: number, time: number, car: Rider, far: number) {
    const { hand } = this.#lookout
    const { tower } = this
    if (this.#lookout.mode !== 'stand') return
    const [x, y, z] = tower.model.marks.nest
    const at = tower.point(x, y, z, this.#spot)
    hand.x = at.x
    hand.y = at.y
    hand.z = at.z
    const alert = far < 62
    const wish = alert ? facing(car.x - at.x, car.z - at.z) : Math.sin(time * 0.24) * 2.4
    this.#sweep = wrap(this.#sweep + wrap(wish - this.#sweep) * (1 - Math.exp(-dt * (alert ? 3 : 0.9))))
    hand.yaw = this.#sweep
    if (this.#tower.state === 'fall') {
      hand.play('panic')
      if (this.#tower.lean < 0.42) return
      const { ax, az } = this.#tower
      this.folk.hop(this.#lookout, -az * 4.6, 4.6, ax * 4.6)
      return
    }
    hand.play(this.truce > 0 ? 'surrender' : alert ? (Math.sin(time * 0.8) > 0 ? 'shout' : 'point') : 'watch')
    if (alert && !this.#called) {
      this.#called = true
      const { fx } = this.#gear
      fx.sound('bugle', at.x, at.y, at.z, 0.8, 1, 34)
      fx.grumble(at.x, at.y, at.z, 1)
    } else if (!alert) this.#called = false
  }

  #crash(car: Rider) {
    const { pens, brake, fx } = this.#gear
    const { speed } = car
    for (const pen of this.pens) {
      if (pen.open || speed < 1.5 || Math.abs(car.y - pen.y) > 3.5 || swept(car, pen.x, pen.z) > 1.3 * pen.size + 1.3) continue
      pens.burst(pen, car.vx * 0.35, 2.5 + speed * 0.06, car.vz * 0.35)
      brake(0.86)
    }
    if (speed > BREAK) {
      for (const wall of this.walls) {
        if (wall.fall.state !== 'up') continue
        const nx = -wall.az
        const nz = wall.ax
        const side = (car.x - wall.x) * nx + (car.z - wall.z) * nz
        const quick = car.vx * nx + car.vz * nz
        if (side * quick > 0 && Math.abs(side) > 1) continue
        const along = (car.x + car.vx * LOOK * 0.5 - wall.x) * wall.ax + (car.z + car.vz * LOOK * 0.5 - wall.z) * wall.az
        if (Math.abs(along) > wall.half + 1.1) continue
        const gap = Math.abs(side) - Math.abs(quick) * LOOK
        if (gap > 1.5) continue
        this.#flatten(wall, Math.abs(quick) > 1 ? Math.sign(quick) : -Math.sign(side) || 1, clamp(speed / 14, 0.6, 2.4), car)
        brake(0.94)
      }
      const { tower } = this
      if (this.#tower.state === 'up' && speed > 7 && swept(car, tower.x, tower.z, 0.12) < 2.6) {
        this.#fell(car.vx, car.vz)
        brake(0.72)
      }
      for (const { player, fall } of this.signs) {
        if (fall.state !== 'up' || swept(car, player.x, player.z, 0.12) > 1.7) continue
        fall.push(car.vx, car.vz, 1.6)
        fx.planks(player.x, player.y + 0.8, player.z, 5, 0.8, car.vx * 0.3, car.vz * 0.3)
        fx.sound('wood', player.x, player.y, player.z, 0.9, 1.1)
        brake(0.95)
      }
    }
    if (this.#tower.state === 'down' && this.#wreck < 2 && speed > 6) {
      const { ax, az } = this.#tower
      for (const k of [2, 5]) {
        if (swept(car, this.tower.x - az * k, this.tower.z + ax * k) > 2) continue
        this.#wreck = 2
        this.tower.hidden = true
        fx.planks(this.tower.x - az * k, this.tower.y + 0.8, this.tower.z + ax * k, 14, 1.1, car.vx * 0.3, car.vz * 0.3)
        fx.pop(this.tower.x - az * k, this.tower.y + 1, this.tower.z + ax * k, 2)
        fx.sound('hull', this.tower.x, this.tower.y, this.tower.z, 0.8, 1.2)
        brake(0.9)
        break
      }
    }
  }

  #flatten(wall: Wall, way: number, kick: number, car: { vx: number; vz: number }) {
    const { fx, world } = this.#gear
    if (!wall.fall.push(-wall.az * way, wall.ax * way, kick)) return
    world.physics.removeStatics(wall.solid)
    wall.solid = []
    fx.planks(wall.x, wall.y + 1, wall.z, 6, 0.9, car.vx * 0.35, car.vz * 0.35)
    fx.sound('hull', wall.x, wall.y, wall.z, 0.8, 1.15)
    fx.shake(wall.x, wall.z, 0.3, 14)
  }

  #fell(vx: number, vz: number) {
    const { fx, world } = this.#gear
    const { tower } = this
    if (!this.#tower.push(vx, vz, 0.42)) return
    world.physics.removeStatics(this.#legs)
    this.#legs = []
    fx.planks(tower.x, tower.y + 0.8, tower.z, 7, 0.9, vx * 0.3, vz * 0.3)
    fx.sound('hull', tower.x, tower.y, tower.z, 0.7, 1, 30)
    fx.sound('creak', tower.x, tower.y + 4, tower.z, 1, 0.75, 34)
    fx.shake(tower.x, tower.z, 0.4, 20)
  }

  blast(x: number, y: number, z: number, reach: number) {
    if (Math.hypot(x - CAMP.x, z - CAMP.z) > CAMP.radius + reach + 6) return
    const { pens, random } = this.#gear
    for (const pen of this.pens) if (!pen.open && Math.hypot(pen.x - x, pen.y + 1 - y, pen.z - z) < reach) pens.burst(pen, (pen.x - x) * 0.6, 4, (pen.z - z) * 0.6)
    for (const wall of this.walls) {
      const dx = wall.x - x
      const dz = wall.z - z
      const along = clamp(-(dx * wall.ax + dz * wall.az), -wall.half, wall.half)
      if (Math.hypot(dx + wall.ax * along, wall.y + 1 - y, dz + wall.az * along) > reach) continue
      this.#flatten(wall, Math.sign(-dx * wall.az + dz * wall.ax) || 1, 2.4, { vx: dx, vz: dz })
    }
    const { tower } = this
    if (Math.hypot(tower.x - x, tower.y + 1.5 - y, tower.z - z) < reach + 1) this.#fell(tower.x - x, tower.z - z)
    for (const one of this.folk.folk) {
      const { hand } = one
      const dx = hand.x - x
      const dz = hand.z - z
      const away = Math.hypot(dx, dz) || 1
      if (one.mode === 'stand' || one.mode === 'hop' || away > reach + 4) continue
      this.folk.hop(one, (dx / away) * (5 + random() * 2), 7 + random() * 2, (dz / away) * (5 + random() * 2))
    }
  }

  #fall(dt: number) {
    const { fx } = this.#gear
    const turned = this.#turned
    for (const wall of this.walls) {
      if (wall.fall.state === 'down') continue
      if (wall.fall.step(dt)) {
        fx.sound('thump', wall.x, wall.y, wall.z, 0.7, 1.2, 18)
        for (let i = 0; i < 5; i++) {
          const k = (i / 4 - 0.5) * 2 * wall.half
          fx.puff('steam', wall.x + wall.ax * k - wall.fall.az * 1.6, wall.y + 0.3, wall.z + wall.az * k + wall.fall.ax * 1.6, 0.8, 0.8, -wall.fall.az * 2, 0.9, wall.fall.ax * 2)
        }
      }
      wall.fall.euler(turned)
      this.player.turn(wall.bone, turned.pitch, turned.yaw, turned.roll)
    }
    const { tower } = this
    if (this.#tower.state !== 'down') {
      if (this.#tower.step(dt)) this.#thud()
      const q = this.#tower.turn(tower.yaw, this.#quat)
      tower.bind(q.x, q.y, q.z, q.w)
    }
    for (const { player, yaw, fall } of this.signs) {
      if (fall.state === 'down') continue
      fall.step(dt)
      const q = fall.turn(yaw, this.#quat)
      player.bind(q.x, q.y, q.z, q.w)
    }
  }

  #thud() {
    const { fx, random } = this.#gear
    const { tower } = this
    const { ax, az } = this.#tower
    for (let k = 1; k < 8; k += 1.4) {
      const x = tower.x - az * k
      const z = tower.z + ax * k
      fx.puff('steam', x, tower.y + 0.5, z, 1.1 + random() * 0.6, 1.1, ax * (random() - 0.5) * 6, 1.4, az * (random() - 0.5) * 6)
      fx.planks(x, tower.y + 0.6, z, 2, 0.9)
    }
    fx.sound('thump', tower.x - az * 5, tower.y, tower.z + ax * 5, 1, 0.6, 40)
    fx.sound('hull', tower.x - az * 5, tower.y, tower.z + ax * 5, 1, 0.8, 40)
    fx.shake(tower.x, tower.z, 0.6, 30)
  }

  #surrender(dt: number) {
    if (this.truce <= 0) {
      if (this.open < this.pens.length || this.#raised > 0) return
      this.truce = TRUCE
      this.folk.truce = true
      this.#gear.world.engine.ctx.events.emit('toast', { text: { en: 'The camp surrenders!', pt: 'O acampamento se rendeu!' }, detail: { en: 'Every cage is open.', pt: 'Todas as gaiolas estão abertas.' } })
      const { flag } = this
      this.#gear.world.progress?.confetti(this.#gear.world.engine.ctx.car.position.clone(), 1.2)
      flag.hidden = false
      let i = 0
      for (const one of this.folk.folk) {
        if (one.mode === 'stand') continue
        const a = 0.5 + i++ * 0.75
        one.home.x = this.flag.x + Math.cos(a) * 2.2
        one.home.z = this.flag.z + Math.sin(a) * 2.2
        if (one.mode !== 'hop' && one.mode !== 'down') one.mode = 'truce'
      }
    }
    this.truce -= dt
    this.#raised = clamp(this.#raised + dt / 2.6)
    const { flag } = this.player.model.marks
    this.flag.at(this.flag.x, CAMP.level + flag[1] + 0.9 + ease(this.#raised) * 4.3, this.flag.z, 0.6 + Math.sin(this.#gear.fx.time * 0.9) * 0.2)
    this.flag.fill = 0.6
    this.flag.gust = 0.3
    if (this.truce <= 0) this.truce = 1e-3
  }

  #mend(dt: number, far: number) {
    const { kegs, pens, troupe } = this.#gear
    if (this.truce > 0.01) {
      this.#lost = 0
      return
    }
    this.#lost = far > HOME ? this.#lost + dt : 0
    if (this.#lost < AWAY || (this.away < 320 && troupe.sight.sees(CAMP.x, CAMP.level + 3, CAMP.z, 28))) return
    this.#lost = -40
    this.#build()
    this.#tower.reset()
    for (const { fall } of this.signs) fall.reset()
    this.#wreck = 0
    this.tower.hidden = false
    this.truce = 0
    this.#raised = 0
    this.flag.hidden = true
    kegs.reset(this.kegs)
    for (const pen of this.pens) if (pen.open) pens.refill(pen)
    this.folk.folk.forEach((one, i) => {
      if (one.first === 'stand') return
      const a = (i / 3) * TAU
      one.home.x = CAMP.x + Math.cos(a) * 2
      one.home.z = CAMP.z + Math.sin(a) * 2
      one.home.yaw = facing(-Math.cos(a), -Math.sin(a))
    })
    this.folk.reset()
    this.traps.reset()
  }

  dispose() {
    const { physics } = this.#gear.world
    for (const wall of this.walls) physics.removeStatics(wall.solid)
    physics.removeStatics(this.#legs)
  }
}
