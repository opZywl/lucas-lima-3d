import { Group } from 'three/webgpu'
import lair from '@shared/lair.json'
import { rest } from '../core/rest'
import type { BiomeId, Frame, GameEvents } from '../types'
import type { World } from '../world/world'
import { Banner } from './banner'
import { Bells } from './bells'
import { Director } from './director'
import { Kit } from './kit'
import type { Play, Verdict } from './play'
import { ROSTER, entryOf, wordsOf, type Entry, type HappeningId } from './roster'
import { Trophies } from './trophies'

type Maker = new (kit: Kit, entry: Entry) => Play
type Phase = 'idle' | 'loading' | 'soon' | 'run' | 'fade'
type Caller = 'director' | 'bell' | 'call'

const PLAYS: Partial<Record<HappeningId, () => Promise<{ default: Maker }>>> = {
  balloons: () => import('./plays/balloons'),
  meteors: () => import('./plays/meteors'),
  bombs: () => import('./plays/bombs'),
  tornado: () => import('./plays/tornado'),
  storm: () => import('./plays/storm'),
  fireworks: () => import('./plays/fireworks'),
  sleigh: () => import('./plays/sleigh'),
  blizzard: () => import('./plays/blizzard'),
  treasure: () => import('./plays/treasure'),
  boulder: () => import('./plays/boulder'),
  party: () => import('./plays/party'),
  sheep: () => import('./plays/sheep'),
  hunt: () => import('./plays/hunt'),
  books: () => import('./plays/books'),
  lesson: () => import('./plays/lesson'),
  ether: () => import('../ether/rain/rain'),
  brooms: () => import('./plays/brooms')
}
const NOTICE: Record<Caller, number> = { director: 9, bell: 5, call: 5 }
const TRAVEL = 8
const HERE = 16
const LAST = 3
const PEAK = 150
const CARRIED = 2
const ADRIFT = 6

export class Happenings {
  readonly group = new Group()
  readonly world: World
  readonly director = new Director(ROSTER.filter(({ id }) => PLAYS[id]))
  readonly trophies = new Trophies()
  readonly kit: Kit
  readonly banner: Banner
  readonly bells: Bells
  #plays = new Map<HappeningId, Promise<Play>>()
  #play: Play | null = null
  #phase: Phase = 'idle'
  #left = 0
  #total = 1
  #beat = 99
  #quiet = 0
  #gone = 0
  #marked = false

  static async create(world: World) {
    const happenings = new Happenings(world)
    await happenings.#settle()
    return happenings
  }

  private constructor(world: World) {
    this.world = world
    this.group.name = 'happenings'
    this.kit = new Kit(world, this.group)
    this.banner = new Banner(world.ui)
    this.bells = new Bells(this.kit, (biome) => this.ring(biome), () => this.#phase === 'idle' && !this.#racing)
    this.director.remember(this.trophies.seen)
    this.#listen()
  }

  async #settle() {
    await this.#ready()
    await this.bells.enter()
  }

  async ahead() {
    for (const load of Object.values(PLAYS)) {
      await rest()
      await load().catch(() => {})
    }
  }

  async #ready() {
    if (this.#marked) return
    this.#marked = true
    await this.kit.marks.enter(this.kit.enter)
  }

  #listen() {
    const { events } = this.world.engine.ctx
    events.on('travel', () => this.stop())
    events.on('lap', () => (this.#quiet = 8))
    events.on('respawn', () => (this.#quiet = Math.max(this.#quiet, 4)))
    events.on('wreck', () => (this.#quiet = Math.max(this.#quiet, 10)))
    events.on('hush', ({ seconds }) => (this.#quiet = Math.max(this.#quiet, seconds)))
    events.on('language', () => this.banner.write())
    events.on('erase', () => this.trophies.erase())
  }

  get active(): HappeningId | null {
    return this.#phase === 'idle' || this.#phase === 'fade' ? null : (this.#play?.entry.id ?? null)
  }

  get phase() {
    return this.#phase
  }

  get play() {
    return this.#play
  }

  get #biome(): BiomeId {
    return this.world.engine.climate.biome
  }

  get #racing() {
    return this.world.game.course?.running ?? false
  }

  get #free() {
    const { world, kit } = this
    const [x, z] = lair.centre
    return world.started && !world.paused && !world.ui.modal && !world.ui.photographing && !world.vehicle.ride && !this.#racing && this.#quiet <= 0 && kit.away(x, z) > PEAK
  }

  #allows = (id: string) => !this.kit.car.afloat || (!!entryOf(id)?.sea && this.director.recent[this.director.recent.length - 1] !== id)

  start(id: string, caller: Caller = 'call', biome: BiomeId = this.#biome, refused: readonly string[] = []) {
    const entry = entryOf(id)
    if (!entry || !PLAYS[entry.id] || this.#phase !== 'idle' || this.#racing) return false
    if (!this.director.open(id)) return false
    this.#phase = 'loading'
    void this.#open(entry, caller, biome, refused)
    return true
  }

  ring(biome: BiomeId) {
    if (this.#phase !== 'idle' || this.#racing) return false
    const id = this.director.pick(biome)
    return id ? this.start(id, 'bell', biome) : false
  }

  #another(caller: Caller, biome: BiomeId, refused: readonly string[]) {
    if (caller === 'call') return false
    const id = this.director.pick(biome, (id) => !refused.includes(id))
    return id ? this.start(id, caller, biome, refused) : false
  }

  stop() {
    if (this.#phase === 'soon' || this.#phase === 'run') this.#finish(null)
  }

  #make(entry: Entry) {
    const known = this.#plays.get(entry.id)
    if (known) return known
    const job = this.#build(entry)
    this.#plays.set(entry.id, job)
    job.catch(() => this.#plays.delete(entry.id))
    return job
  }

  async #build(entry: Entry) {
    await this.#ready()
    const { default: Kind } = await PLAYS[entry.id]!()
    const play = new Kind(this.kit, entry)
    await play.build()
    return play
  }

  async #open(entry: Entry, caller: Caller, biome: BiomeId, refused: readonly string[]) {
    const play = await this.#make(entry).catch((error) => {
      console.warn(`happening ${entry.id}`, error)
      return null
    })
    const ready = play && this.world.started && !this.#racing
    if (play) {
      play.biome = this.#biome
      play.done = play.time = 0
      play.goal = entry.goal
      play.seconds = entry.seconds
      play.place = null
    }
    if (!ready || !play.open()) {
      play?.shut()
      this.#phase = 'idle'
      this.director.refuse(entry.id)
      if (ready && this.#another(caller, biome, [...refused, entry.id])) return
      this.director.left = Math.min(this.director.left, 12)
      return
    }
    this.#play = play
    const { place } = play
    const trip = place ? this.kit.away(place.x, place.z) / TRAVEL : 0
    this.#total = this.#left = Math.min(26, NOTICE[caller] + trip)
    this.#beat = 99
    this.#phase = 'soon'
    this.trophies.watch(entry.id)
    this.banner.soon(entry.id, wordsOf(entry, play.biome, play.goal), this.#total)
    this.kit.voice.say('start', { rate: 0.8 })
    this.#tell(entry.id, 'soon')
  }

  #tell(id: string, state: GameEvents['happening']['state']) {
    this.world.engine.ctx.events.emit('happening', { id, state, position: this.#play?.place ?? null })
  }

  #begin(play: Play) {
    if (play.place && this.kit.away(play.place.x, play.place.z) > play.within) return this.#finish(null)
    this.#phase = 'run'
    this.#total = this.#left = play.left = play.seconds
    this.#beat = 99
    play.go()
    this.banner.run()
    this.kit.voice.say('start', { rate: 1.12 })
    this.#tell(play.entry.id, 'start')
  }

  #finish(verdict: Verdict | null) {
    const play = this.#play
    if (!play) return
    const { id } = play.entry
    this.#phase = 'fade'
    play.leave(verdict)
    if (!verdict) {
      this.banner.clear()
      this.#tell(id, 'end')
      return
    }
    const won = verdict === 'won'
    const wins = won ? this.trophies.win(id) : this.trophies.won(id)
    this.banner.done(won, wins, play.score, play.words(verdict))
    this.kit.voice.say(won ? 'won' : 'lost')
    if (won) {
      const { position } = this.kit.car
      this.kit.confetti(position.x, position.y + 2.4, position.z, 1.4)
    }
    this.#tell(id, verdict)
  }

  #soon(play: Play, dt: number) {
    play.time += dt
    if (!this.world.ui.photographing) this.#left -= dt
    if (play.place && this.kit.away(play.place.x, play.place.z) < HERE) this.#left = Math.min(this.#left, LAST)
    play.soon(dt, this.#left)
    this.#show(play)
    this.#tick(LAST)
    if (this.#left <= 0) this.#begin(play)
  }

  #run(play: Play, dt: number) {
    play.time += dt
    if (!this.world.ui.photographing) this.#left -= dt
    play.left = Math.max(0, this.#left)
    let verdict = play.step(dt)
    if (!verdict && this.#left <= 0) verdict = play.timeUp()
    if (verdict) return this.#finish(verdict)
    if (play.place && play.entry.reach && this.kit.away(play.place.x, play.place.z) > play.entry.reach) return this.#finish(null)
    this.#show(play)
    this.#tick(5)
  }

  #tick(from: number) {
    const beat = Math.ceil(this.#left)
    if (beat === this.#beat) return
    this.#beat = beat
    if (beat > 0 && beat <= from) this.kit.voice.say('count', { rate: 1 + (from - beat) * 0.06 })
  }

  #show(play: Play) {
    const { place } = play
    const { camera } = this.kit.ctx
    let turn = 0
    if (place) {
      const { elements } = camera.matrixWorld
      const dx = place.x - camera.position.x
      const dz = place.z - camera.position.z
      turn = (Math.atan2(dx * elements[0] + dz * elements[2], -(dx * elements[8] + dz * elements[10])) * 180) / Math.PI
    }
    this.banner.update(this.#left, this.#total, play.score, place ? this.kit.away(place.x, place.z) : null, turn)
  }

  update(frame: Frame) {
    const { world, kit } = this
    if (world.paused) return
    const dt = Math.min(frame.dt, 0.05)
    kit.calm = world.ui.settings.reduced
    kit.sense()
    this.#quiet = Math.max(0, this.#quiet - dt)
    const play = this.#play
    const { ride } = world.vehicle
    this.#gone = ride ? this.#gone + dt / CARRIED : kit.car.afloat && !play?.entry.sea ? this.#gone + dt / ADRIFT : 0
    if (this.#racing || this.#gone > 1) this.stop()
    if (this.#phase === 'soon' && play) this.#soon(play, dt)
    else if (this.#phase === 'run' && play) this.#run(play, dt)
    else if (this.#phase === 'fade' && play) {
      if (play.fade(dt)) {
        play.shut()
        this.#play = null
        this.#phase = 'idle'
        this.director.close()
      }
    } else if (this.#phase === 'idle') {
      const id = this.director.tick(dt, { free: this.#free, biome: this.#biome, allows: this.#allows })
      if (id) this.start(id, 'director')
    }
    this.bells.step(dt)
    kit.step(dt)
  }
}
