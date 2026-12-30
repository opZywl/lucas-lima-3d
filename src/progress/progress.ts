import { Group, Vector3 } from 'three/webgpu'
import { ROSTER } from '../happenings/roster'
import type { Frame } from '../types'
import { arrivalNote, placeNote } from '../ui/toasts'
import type { World } from '../world/world'
import { Beacon } from './beacon'
import { Company } from './company'
import { Confetti } from './confetti'
import { Driving, type Span } from './driving'
import { Hats } from './hats'
import type { Reward } from './rewards'
import { Voyage } from './voyage'
import { Witness } from './witness'

const CARRY = 0.8
const CLOSE = 6
const QUIET = 5
const SPACING = 0.55

const spans = (kind: string, list: { road: string; width: number; points: readonly (readonly number[])[] }[]): Span[] => list.map((item) => ({ id: `${kind}:${item.road}`, half: item.width / 2, points: item.points }))

export class Progress {
  readonly group = new Group()
  readonly world: World
  readonly confettis: Confetti
  readonly beacon: Beacon
  readonly hats: Hats | null
  #driving: Driving
  #company: Company
  #voyage: Voyage
  #carried = new Vector3()
  #look = new Vector3()
  #parties = 0
  #wait = 0
  #age = 0

  static async create(world: World) {
    const hats = await Hats.create(world.engine.ctx, world.car.body).catch((error) => {
      console.warn('hats', error)
      return null
    })
    return new Progress(world, hats)
  }

  private constructor(world: World, hats: Hats | null) {
    this.world = world
    this.hats = hats
    this.group.name = 'progress'
    const { ctx, layout } = world.engine
    const { board, ledger, places, wardrobe } = world.ui.achievements
    this.confettis = new Confetti(ctx)
    this.beacon = new Beacon(ctx)
    this.group.add(this.confettis.mesh, this.beacon.group)
    if (hats) this.group.add(hats.seat)
    this.#driving = new Driving(ledger, spans('bridges', layout.bridges), spans('tunnels', layout.tunnels))
    const landings = world.regions.points('landing').map((point) => ({ id: String((point as { id?: string }).id ?? point.at.join()), x: point.at[0], z: point.at[2] }))
    this.#voyage = new Voyage(ledger, layout.river, landings)
    const creatures = world.regions.points('animal').map((point) => ({ kind: String((point as { kind?: string }).kind ?? 'animal'), x: point.at[0], z: point.at[2] }))
    this.#company = new Company(ledger, creatures, () => world.people?.bodies() ?? [])
    const { near, sees } = new Witness(ctx.car.position, ctx.camera, world.physics)
    Object.assign(world.ui.achievements, { near, sees })
    const { sparks } = world.game
    board.setTotal('gems', sparks.spots.length)
    ledger.reach('gems', sparks.taken.size)
    board.setTotal('wonAll', ROSTER.length)
    hats?.wear(wardrobe.worn.hat, true)
    const paint = wardrobe.get(wardrobe.worn.paint)
    if (paint) this.#dress(paint)
    wardrobe.onWear = (reward) => this.#dress(reward)
    this.#listen(places)
  }

  #dress(reward: Reward) {
    if (reward.kind === 'hat') this.hats?.wear(reward.id)
    if (reward.kind === 'paint' && reward.colors) this.world.car.paint(reward.colors[0], reward.colors[1], reward.pattern)
    this.world.audio.play('soft', { volume: 0.7, rate: 1.3 })
  }

  #listen(places: World['ui']['achievements']['places']) {
    const { world } = this
    const { ctx } = world.engine
    const { ui } = world
    this.#driving.biome = ctx.climate.biome
    ctx.events.on('biome', ({ id }) => (this.#driving.biome = id))
    ctx.events.on('jump', ({ meters }) => this.#driving.leapt(meters))
    ctx.events.on('horn', () => this.#company.honk(ctx.car.position.x, ctx.car.position.z))
    ctx.events.on('lap', () => this.confetti(ctx.car.position, 1.4))
    ui.achievements.onParty = () => (this.#parties = Math.min(3, this.#parties + 1))
    ctx.events.on('hush', ({ seconds }) => (this.#wait = Math.max(this.#wait, seconds)))
    places.onFound = (place, found) => {
      const total = places.list.length
      ctx.events.emit('place', { id: place.id, found, total })
      if (this.#age > QUIET) ui.notes.show(placeNote(place, found, total))
    }
    places.onArrive = (place) => {
      ui.achievements.ledger.reach('follow', 1)
      this.beacon.arrive()
      this.confetti(ctx.car.position, 0.45)
      ui.notes.show(arrivalNote(place))
    }
    places.onFollow = (place) => {
      this.beacon.aim(place && { x: place.x, z: place.z, r: place.r, biome: place.biome })
    }
    if (places.target) places.onFollow(places.target)
  }

  confetti(at: Vector3, power = 1) {
    const { car } = this.world.engine.ctx
    const near = at.distanceTo(car.position) < CLOSE
    this.confettis.calm = this.world.ui.settings.reduced
    this.confettis.fire(at, power, near ? this.#carried.copy(car.velocity).multiplyScalar(CARRY) : undefined)
    this.world.audio.play('ball', { position: at, rate: 1.9, volume: 0.5 })
    this.world.audio.play('soft', { position: at, rate: 1.5, volume: 0.6 })
  }

  update(frame: Frame) {
    const { world } = this
    const { ctx } = world.engine
    const { dt } = frame
    const { position, velocity } = ctx.car
    const { ledger, places } = world.ui.achievements
    this.confettis.update()
    this.beacon.calm = world.ui.settings.reduced
    if (this.hats) {
      this.hats.calm = world.ui.settings.reduced
      this.hats.update(dt, ctx.car)
      this.beacon.lift = this.hats.height
    }
    this.beacon.update(dt, ctx.car)
    if (!world.started || world.paused) return
    this.#age += dt
    this.#driving.update(dt, ctx.car, true)
    this.#voyage.update(dt, ctx.car)
    this.#company.update(dt, position.x, position.z, velocity.length())
    ctx.camera.getWorldDirection(this.#look)
    const flat = Math.hypot(this.#look.x, this.#look.z) || 1
    places.update(dt, position.x, position.z, this.#look.x / flat, this.#look.z / flat)
    ledger.update(dt)
    this.#party(dt)
  }

  #party(dt: number) {
    this.#wait -= dt
    if (!this.#parties || this.#wait > 0) return
    this.#parties--
    this.#wait = SPACING
    this.confetti(this.world.engine.ctx.car.position, 1)
    this.world.audio.play('gift', { volume: 0.8 })
  }
}
