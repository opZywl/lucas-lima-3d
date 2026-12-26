import type { Collider, EventQueue, TempContactForceEvent, TempContactManifold, World } from '@dimforge/rapier3d-compat'
import type { Events } from '../core/events.ts'
import type { GameEvents, ImpactKind } from '../types.ts'
import { quat, turnBy, unit, vec } from './math.ts'
import { PACE } from './pace.ts'

const SLOTS = 6
const REST = 0.14
const CAR = -1
const FULL_BLOW = 18
const TOUCHING = 0.05

export interface ImpactSource {
  dynamicOf(collider: number): number | undefined
  isCar(collider: number): boolean
  kindOf(collider: number, x: number, z: number): ImpactKind
  massOf(index: number): number
  nameOf(index: number): ImpactKind
  dozing(index: number): boolean
  struck(index: number, time: number): void
}

interface Slot {
  kind: ImpactKind
  force: number
  x: number
  y: number
  z: number
  owner: number
}

export class Impacts {
  carMass = 1650
  #world: World
  #events: Events
  #source: ImpactSource
  #slots: Slot[] = Array.from({ length: SLOTS }, () => ({ kind: 'soft', force: 0, x: 0, y: 0, z: 0, owner: 0 }))
  #last = new Map<number, number>()
  #payload: GameEvents['impact']
  #time = 0
  #point = vec()
  #centre = vec()
  #turn = quat()
  #found = false
  #firstIsLoose = true

  constructor(world: World, events: Events, source: ImpactSource, position: GameEvents['impact']['position']) {
    this.#payload = { kind: 'soft', force: 0, position }
    this.#world = world
    this.#events = events
    this.#source = source
  }

  collect(queue: EventQueue, time: number) {
    this.#time = time
    queue.drainContactForceEvents(this.#take)
  }

  strike(kind: ImpactKind, force: number, x: number, y: number, z: number, owner = CAR) {
    if (force < 0.02) return
    let weakest = this.#slots[0]
    for (const slot of this.#slots) {
      if (slot.force > 0 && slot.owner === owner) {
        weakest = slot
        break
      }
      if (slot.force < weakest.force) weakest = slot
    }
    if (weakest.force >= force) return
    weakest.kind = kind
    weakest.force = force
    weakest.x = x
    weakest.y = y
    weakest.z = z
    weakest.owner = owner
  }

  flush() {
    for (const slot of this.#slots) {
      if (slot.force <= 0) continue
      this.#payload.kind = slot.kind
      this.#payload.force = slot.force
      this.#payload.position.set(slot.x, slot.y, slot.z)
      this.#last.set(slot.owner, this.#time)
      slot.force = 0
      this.#events.emit('impact', this.#payload)
    }
  }

  #take = (event: TempContactForceEvent) => {
    const one = event.collider1()
    const two = event.collider2()
    const source = this.#source
    const first = source.dynamicOf(one)
    const second = source.dynamicOf(two)
    const car = source.isCar(one) || source.isCar(two)
    if ((first !== undefined && source.dozing(first)) || (second !== undefined && source.dozing(second))) return
    const owner = first ?? second ?? CAR
    if (car && owner !== CAR) source.struck(owner, this.#time)
    if (this.#time - (this.#last.get(owner) ?? -9) < REST) return
    const a = first === undefined ? Infinity : source.massOf(first)
    const b = second === undefined ? Infinity : source.massOf(second)
    const mass = Math.min(a, b, car ? this.carMass : Infinity)
    if (!Number.isFinite(mass)) return
    const jolt = (event.totalForceMagnitude() * this.#world.timestep * PACE) / mass
    const heft = Math.min(1, 0.55 + Math.sqrt(mass / 160) * 0.45)
    const force = unit((jolt / FULL_BLOW) * heft)
    if (force < 0.03) return
    const c1 = this.#world.getCollider(one)
    const c2 = this.#world.getCollider(two)
    if (!c1 || !c2) return
    this.#locate(c1, c2)
    const { x, y, z } = this.#point
    const kind = first !== undefined ? source.nameOf(first) : second !== undefined ? source.nameOf(second) : source.kindOf(source.isCar(one) ? two : one, x, z)
    this.strike(kind, force, x, y, z, owner)
  }

  #locate(one: Collider, two: Collider) {
    this.#found = false
    this.#firstIsLoose = !!one.parent()
    const loose = this.#firstIsLoose ? one : two
    loose.translation(this.#centre)
    loose.rotation(this.#turn)
    this.#point.x = this.#point.y = this.#point.z = 0
    this.#world.contactPair(one, two, this.#touch)
    turnBy(this.#point, this.#turn, this.#point)
    this.#point.x += this.#centre.x
    this.#point.y += this.#centre.y
    this.#point.z += this.#centre.z
  }

  #touch = (manifold: TempContactManifold, flipped: boolean) => {
    if (this.#found || manifold.numContacts() === 0 || manifold.contactDist(0) > TOUCHING) return
    this.#found = !!(this.#firstIsLoose === flipped ? manifold.localContactPoint2(0, this.#point) : manifold.localContactPoint1(0, this.#point))
  }
}
