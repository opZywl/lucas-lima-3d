import type { Group, Material } from 'three/webgpu'
import type { Order } from '../../people/draw/wardrobe.ts'
import { clamp, damp, ease, wrapAngle } from '../../wings/math.ts'
import type { Route } from '../../wings/sky/route.ts'
import type { Crew } from '../draw/crew.ts'
import type { Stage } from '../draw/stage.ts'
import type { Scene } from '../owls/roost.ts'
import { span, wayOf, type WayId } from '../ways.ts'
import { Floater, type Load } from './floater.ts'
import { Bed, Camp, Cat, Held, Picnic, Shelf, Stall } from './goods.ts'

const who = (age: NonNullable<Order['age']>): Order => ({ biome: 'mistico', age })

export const LOADS = {
  picnic: {
    weave: 'stars',
    way: 'rugs',
    from: 0.1,
    speed: 2.2,
    seats: [
      { role: 'sip', x: -0.76, z: 0.5, look: [0.2, -0.3], order: who('adult'), seed: 31 },
      { role: 'sip', x: 0.78, z: 0.42, look: [-0.2, -0.3], order: who('elder'), seed: 8 },
      { role: 'treat', x: -0.45, z: -1.2, look: [0.27, -0.33], order: who('child'), seed: 14 }
    ]
  },
  pup: { weave: 'paws', way: 'rugs', from: 0, speed: 2.2, seats: [] },
  scouts: {
    weave: 'comets',
    way: 'scout',
    from: 0.4,
    speed: 3,
    seats: [
      { role: 'scope', x: -0.52, z: -0.62, look: [-0.6, -5], order: who('child'), seed: 5 },
      { role: 'peek', x: 0.5, z: -0.56, look: [0.8, -5], order: who('child'), seed: 22 }
    ]
  },
  sleeper: { weave: 'moons', way: 'high', from: 0, speed: 2.4, seats: [{ role: 'doze', x: 0, z: 0.05, look: [0, -5], order: who('elder'), seed: 1 }] },
  reader: { weave: 'braces', way: 'high', from: 0.5, speed: 2.4, seats: [{ role: 'study', x: 0, z: 0.55, look: [0, -5], order: who('teen'), seed: 9 }] },
  stall: { weave: 'zigzag', way: 'market', from: 0.3, speed: 2.2, seats: [{ role: 'sell', x: -0.12, z: 0.35, look: [0.5, -5], order: who('adult'), seed: 27 }] }
} satisfies Record<string, Load>

const GREET = 56
const SHOCK = 44
const FLAP = 10
const TRAIN = 46
const DOOR = [231, 18, 31] as const
const HEEL = 5.8
const TUMBLE = 0.95
const FRIENDLY = 34
const SHOP = 24
const PATIENCE = 9

class Pup {
  readonly self: Floater
  readonly master: Floater
  mood: 'heel' | 'sniff' | 'dash' = 'heel'
  #left = 7
  #roll = 0
  #joy = 0
  #side = 0

  constructor(self: Floater, master: Floater) {
    this.self = self
    this.master = master
    self.quick = 5
  }

  tumble() {
    if (this.#roll <= 0) this.#roll = TUMBLE
  }

  update(dt: number, { car, calm }: Scene) {
    const { self, master } = this
    const { length } = self.route
    const raw = master.along - self.along
    const gap = raw - length * Math.round(raw / length)
    const { clock, rug } = self
    this.#left -= dt
    if (this.mood === 'heel' && this.#left < 0 && gap > 0 && gap < HEEL + 2) {
      this.mood = 'sniff'
      this.#left = 2.4 + self.random() * 1.8
      this.#side = self.random() < 0.5 ? -0.7 : 0.7
    } else if (this.mood === 'sniff' && this.#left < 0) this.mood = 'dash'
    else if (this.mood === 'dash' && gap < HEEL + 0.6) {
      this.mood = 'heel'
      this.#left = 9 + self.random() * 9
      this.#side = 0
      this.#joy = 1
      rug.flap(3)
    }
    const sniff = this.mood === 'sniff' ? 1 : 0
    const dash = this.mood === 'dash' ? 1 : 0
    const friendly = self.car < FRIENDLY ? 1 : 0
    this.#joy = Math.max(this.#joy - dt * 0.4, friendly * 0.75, dash * 0.4)
    self.wish = sniff ? 0.1 : dash ? 2.8 : clamp(1 + (gap - HEEL) * 0.3, 0.15, 2.2)
    self.wag += (0.03 + 0.13 * this.#joy * (1 - sniff) - self.wag) * damp(5, dt)
    self.nose += ((sniff ? -0.62 + 0.14 * Math.sin(clock * 17) : friendly ? 0.35 : 0) - self.nose) * damp(7, dt)
    self.tail += (0.3 + 0.5 * this.#joy * Math.sin(clock * 11 + 1.2) - self.tail) * damp(12, dt)
    self.side += (this.#side - self.side) * damp(2, dt)
    const turn = friendly && !sniff ? clamp(wrapAngle(Math.atan2(rug.x - car.x, rug.z - car.z) - rug.yaw), -0.5, 0.5) : 0
    self.look += (turn - self.look) * damp(3, dt)
    this.#roll = Math.max(0, this.#roll - dt)
    const over = this.#roll > 0 ? 1 - this.#roll / TUMBLE : 0
    self.extra = calm ? 0 : ease(0, 1, over) * Math.PI * 2
    self.rise = Math.sin(over * Math.PI) * 0.9 + dash * (calm ? 0.1 : 0.4) * Math.abs(Math.sin(clock * 5.4))
  }
}

export class Caravan {
  readonly all: Floater[]
  readonly picnic: Floater
  readonly pup: Pup
  readonly scouts: Floater
  readonly sleeper: Floater
  readonly reader: Floater
  readonly stall: Floater
  readonly bed: Bed
  #close = new Set<Floater>()
  #patience = PATIENCE

  constructor(stage: Stage, material: Material, parent: Group) {
    const routes = new Map<WayId, Route>()
    const open = (load: Load, seed: number) => {
      if (!routes.has(load.way)) routes.set(load.way, wayOf(load.way))
      const floater = new Floater(load, routes.get(load.way)!, material, seed)
      parent.add(floater.rug.group)
      return floater
    }
    this.picnic = open(LOADS.picnic, 1)
    this.pup = new Pup(open(LOADS.pup, 2), this.picnic)
    this.scouts = open(LOADS.scouts, 3)
    this.sleeper = open(LOADS.sleeper, 4)
    this.reader = open(LOADS.reader, 5)
    this.stall = open(LOADS.stall, 6)
    this.bed = new Bed(stage)
    this.picnic.goods.push(new Picnic(stage))
    this.scouts.goods.push(new Camp(stage))
    this.sleeper.goods.push(this.bed)
    this.reader.goods.push(new Shelf(stage))
    this.stall.goods.push(new Stall(stage), new Cat(stage))
    for (const one of [...this.picnic.folk, ...this.scouts.folk]) if (one.role === 'sip' || one.role === 'scope') one.holds = new Held(stage, one.role === 'sip' ? 'mug' : 'glass')
    this.all = [this.picnic, this.pup.self, this.scouts, this.sleeper, this.reader, this.stall]
    this.#heel()
  }

  #heel() {
    this.pup.self.along = this.picnic.along - HEEL
  }

  welcome() {
    const { route, speed } = this.picnic
    this.picnic.along = route.near(...DOOR, 0, route.length, 1) - speed * 5
    this.#heel()
  }

  #gap({ rug }: Floater, x: number, y: number, z: number) {
    return span(rug.x - x, rug.y - y, rug.z - z)
  }

  horn(x: number, y: number, z: number) {
    for (const floater of this.all) {
      if (this.#gap(floater, x, y, z) > GREET) continue
      floater.greet(2 + floater.random())
      floater.rug.honk()
      if (floater === this.pup.self) this.pup.tumble()
      if (floater === this.sleeper) this.bed.ring()
    }
  }

  boom(x: number, y: number, z: number) {
    for (const floater of this.all) {
      if (this.#gap(floater, x, y, z) > SHOCK) continue
      floater.rug.flap(7)
      for (const { guest, role } of floater.folk) if (role !== 'doze') guest.actor.feel('bang', 1)
    }
  }

  #space() {
    const { sleeper, reader } = this
    const { length } = sleeper.route
    const off = sleeper.along - length / 2 - reader.along
    reader.wish = clamp(1 + (off - length * Math.round(off / length)) * 0.03, 0.8, 1.2)
  }

  #trade(dt: number, pace: number) {
    const { stall } = this
    const near = stall.car < SHOP && pace < 9
    this.#patience = clamp(this.#patience + (near ? -dt : dt * 0.5), 0, PATIENCE)
    stall.wish = near && this.#patience > 0 ? 0.12 : 1
  }

  update(dt: number, scene: Scene) {
    const { train } = scene
    this.#space()
    this.#trade(dt, scene.pace)
    this.pup.update(dt, scene)
    for (const floater of this.all) {
      floater.update(dt, scene)
      const near = floater.away < FLAP
      if (near && !this.#close.has(floater)) {
        this.#close.add(floater)
        scene.say('carpetFlap', { position: floater.rug, volume: 0.6 })
      } else if (!near) this.#close.delete(floater)
    }
    if (train && this.#gap(this.scouts, train.x, train.y, train.z) < TRAIN) this.scouts.greet(0.4)
  }

  paint(stage: Stage, crew: Crew, dt: number) {
    for (const floater of this.all) floater.paint(stage, crew, dt)
  }

  dispose() {
    for (const { rug } of this.all) rug.group.removeFromParent()
  }
}
