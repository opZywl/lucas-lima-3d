import { Matrix4, Quaternion, Vector3 } from 'three/webgpu'
import { magic } from '../../audio/magic.ts'
import type { Sight } from '../../core/sight.ts'
import { clamp, damp, mix, smooth } from '../../happenings/ease.ts'
import { HALO, type Glow } from '../../hunt/draw/glow.ts'
import type { Vec3Like } from '../../types.ts'
import type { World } from '../../world/world.ts'
import { Books, CLOTHS, HINGE, SHUT, THICK, gallop, lying, shelf, soar, stature, type Book } from '../draw/books.ts'
import { tint, type Tint } from '../draw/tones.ts'
import { Flock, type Bird, type Guest, type Nest, type Seat } from './flock.ts'
import { Ledges } from './ledges.ts'

const FAR = 175
const LOOKS = 2
const FADE = 0.7
const HEARD = 58
const EARSHOT = 14
const STILL = 3.2
const VISIT = 42
const AGAIN = 16
const BONNET = new Vector3(0, 1.32, -1.42)
const MOTH = 0.26
const LAMP: Tint = tint('#fff0c8')
const UP = new Vector3(0, 1, 0)
const RUSTLE = 0.5

interface Home {
  flock: Flock
  ledges: Ledges | null
  region: string
  books: Book[]
  moth: Book
  veil: number
}

type Point = { region: string; at: [number, number, number]; radius: number; height: number; count: number }

export class Aloft {
  readonly books: Books
  readonly homes: Home[]
  readonly bonnet: Seat = { x: 0, y: 0, z: 0, yaw: 0, raised: true, taken: false }
  #world: World
  #off: (() => void)[]
  #fled = false
  #still = 0
  #again = 0
  #hush = 0
  readonly #goal = new Quaternion()
  readonly #flat = new Quaternion()
  readonly #basis = new Matrix4()
  readonly #out = new Vector3()
  readonly #side = new Vector3()
  readonly #spot = new Vector3()

  static async create(world: World) {
    const points = world.regions.points('books') as unknown as Point[]
    return points.length ? new Aloft(world, points, await shelf(world.engine.ctx.assets)) : null
  }

  private constructor(world: World, points: Point[], moulds: Awaited<ReturnType<typeof shelf>>) {
    this.#world = world
    const { events, car } = world.engine.ctx
    this.books = new Books(moulds, points.reduce((sum, { count }) => sum + count + 1, 0), true)
    const { all } = this.books
    const cloths = CLOTHS.map(tint)
    all.forEach((book, i) => book.dye(...cloths[i % cloths.length]))
    let first = 0
    this.homes = points.map(({ region, at: [x, y, z], radius, height, count }, i) => {
      const nest: Nest = { x, y, z, radius, height }
      const books = all.slice(first, (first += count))
      return { flock: new Flock(nest, count, i % 2 ? -1 : 1), ledges: null, region, books, moth: all[first++], veil: 0 }
    })
    this.#off = [
      events.on('horn', () => this.call(car.position)),
      events.on('boom', ({ position, radius }) => this.scare(position, radius + 16)),
      events.on('happening', ({ id, state }) => id === 'books' && (this.#fled = state === 'soon' || state === 'start'))
    ]
  }

  scare(from: Guest | Vector3, reach: number) {
    for (const { flock, veil } of this.homes) if (veil > 0 && flock.scare(from, reach)) this.#rustle(flock, from, 1.1)
  }

  call(from: Vec3Like) {
    let heard = 0
    for (const { flock, veil } of this.homes) if (veil > 0) heard += flock.honk(from, HEARD)
    if (heard) magic.play('pageTurn', { position: from, volume: 1.2, rate: 0.75 })
  }

  #rustle({ birds }: Flock, { x, z }: { x: number; z: number }, volume: number) {
    if (this.#hush > 0) return
    this.#hush = RUSTLE
    const near = birds.reduce((best, bird) => (Math.hypot(bird.at.x - x, bird.at.z - z) < Math.hypot(best.at.x - x, best.at.z - z) ? bird : best))
    magic.play('bookFlutter', { position: near.at, volume, rate: 0.9 + Math.random() * 0.3 })
  }

  #park(guest: Guest) {
    const { group } = this.#world.car
    const { bonnet } = this
    this.#spot.copy(BONNET).applyQuaternion(group.quaternion).add(group.position)
    bonnet.x = this.#spot.x
    bonnet.y = this.#spot.y
    bonnet.z = this.#spot.z
    const { forward } = this.#world.engine.ctx.car
    bonnet.yaw = Math.atan2(forward.x, forward.z)
    if (bonnet.taken && guest.pace > 1) for (const { flock } of this.homes) flock.shoo(bonnet, guest)
  }

  #visit(dt: number, guest: Guest) {
    this.#again -= dt
    this.#still = guest.pace < 0.4 ? this.#still + dt : 0
    if (this.#still < STILL || this.#again > 0 || this.bonnet.taken) return
    this.#again = AGAIN
    let best: Home | null = null
    for (const home of this.homes) if (home.veil === 1 && home.flock.near(guest) < VISIT && (!best || home.flock.near(guest) < best.flock.near(guest))) best = home
    best?.flock.invite(this.bonnet)
  }

  update(dt: number, eye: Vector3, sight: Sight, guest: Guest, glow: Glow) {
    const { physics, regions, engine } = this.#world
    let busy = false
    this.#hush -= dt
    this.#park(guest)
    for (const home of this.homes) {
      const { flock, region, books, moth } = home
      const shown = flock.near(eye) < FAR && regions.ready.has(region) && !(this.#fled && region === 'mistico')
      home.veil = clamp(home.veil + ((shown ? 1 : -1) * dt) / FADE)
      const awake = home.veil > 0
      for (const book of books) book.shown = awake
      moth.shown = awake && flock.glade !== null
      if (!awake) continue
      const ledges = (home.ledges ??= new Ledges(flock, physics, engine.ctx.ground))
      if (!busy && !ledges.done) {
        busy = true
        ledges.look(LOOKS)
      }
      if (flock.step(dt, guest)) this.#rustle(flock, guest, 1)
      const veil = smooth(home.veil)
      const size = veil * (flock.within ? 1 : clamp(1.28 + (flock.nest.radius - 5) * 0.085, 1.25, 1.8))
      flock.birds.forEach((bird, i) => this.#pose(bird, books[i], dt, size, guest, glow))
      if (moth.shown) this.#flit(flock, moth, veil)
    }
    this.#visit(dt, guest)
    this.books.flush(eye, sight, FAR)
  }

  #flit({ moth, time }: Flock, book: Book, veil: number) {
    book.keep()
    const { place, pose, look } = book
    pose.x = pose.y = 0.42 + Math.sin(time * 26) * 0.8
    look.w = 1.4
    book.face(soar(moth.yaw, 0.25, 0, this.#goal), 1)
    place.set(moth.at.x, moth.at.y, moth.at.z, MOTH * veil)
  }

  #show(yaw: number, out: Quaternion) {
    const face = this.#out.set(Math.sin(yaw), -0.18, Math.cos(yaw)).normalize()
    const side = this.#side.crossVectors(face, UP).normalize()
    return out.setFromRotationMatrix(this.#basis.makeBasis(side, face, this.#spot.crossVectors(side, face)))
  }

  #pose(bird: Bird, book: Book, dt: number, size: number, guest: Guest, glow: Glow) {
    book.keep()
    const { place, pose, look } = book
    const { mood, habit, effort, beat, age, yaw, at } = bird
    const force = mix(0.1, 0.74, effort)
    const goal = soar(yaw, bird.climb, bird.bank, this.#goal)
    let open = 0.24 + Math.sin(beat) * force
    let bend = Math.cos(beat) * 0.55 * force
    let leaf = 0.05 + 0.05 * Math.sin(beat * 0.7)
    let lift = 0
    let quick = 18
    let shine = 0.45
    if (mood === 'dive') {
      const flare = smooth((age / bird.span - 0.72) / 0.28)
      goal.slerp(this.#flat.setFromAxisAngle(UP, yaw), flare)
      lift = flare * HINGE * 0.5 * size
    } else if (mood === 'rest') {
      bend = 0
      quick = 11
      if (habit === 'read') {
        goal.setFromAxisAngle(UP, yaw)
        const leafing = Math.max(0, Math.sin(age * 1.7)) ** 6
        open = 0.09 + leafing * 0.08
        leaf = 0.08 + leafing * 0.5
        lift = HINGE * 0.5 * size
        if (leafing > 0.5) this.#murmur(bird, guest)
      } else if (habit === 'nap') {
        lying(yaw, goal)
        open = SHUT - 0.05 * (1 + Math.sin(age * 2.3))
        leaf = 0
        lift = THICK * 0.5 * size
        shine = 0.2
      } else {
        const walks = age % 3.4 < 1.9
        gallop(yaw, walks ? Math.sin(bird.walk * 9) * 0.16 : -0.32 * Math.max(0, Math.sin(age * 7)), goal)
        open = 1.16
        lift = stature(pose.x) * size + (walks ? Math.abs(Math.sin(bird.walk * 9)) * 0.12 : 0)
      }
    } else if (mood === 'page' && age > bird.wait) {
      this.#show(yaw, goal)
      open = 0.2
      bend = 0
      leaf = 0.1 + 0.34 * Math.max(0, Math.sin((age - bird.wait) * 9)) * smooth(1.2 - age + bird.wait)
      shine = 2.1
    } else if (bird.snap < 0.42) {
      open = bird.snap < 0.2 ? SHUT : 0.5
      bend = 0
      quick = 42
    }
    const share = 1 - Math.exp(-quick * dt)
    pose.x += (open - pose.x) * share
    pose.y += (open - pose.y) * share
    pose.z += (bend - pose.z) * share
    pose.w += (leaf - pose.w) * share
    look.w = damp(look.w, shine, shine > look.w ? 12 : 4, dt)
    book.face(goal, 1 - Math.exp(-Math.min(quick, 14) * dt))
    place.set(at.x, at.y + lift, at.z, Math.max(0.001, size))
    const lit = clamp(look.w - 0.8)
    if (lit > 0.02) glow.add(HALO, at.x, at.y, at.z, 2.3 * size, LAMP[0] * lit * 0.7, LAMP[1] * lit * 0.7, LAMP[2] * lit * 0.7)
  }

  #murmur({ at }: Bird, { x, z }: Guest) {
    if (this.#hush > 0 || Math.hypot(at.x - x, at.z - z) > EARSHOT) return
    this.#hush = 1.6
    magic.play('pageTurn', { position: at, volume: 0.8, rate: 0.9 + Math.random() * 0.25 })
  }

  dispose() {
    for (const off of this.#off) off()
    this.books.dispose()
  }
}
