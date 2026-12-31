import type { Group } from 'three/webgpu'
import type { Ctx } from '../../core/context.ts'
import { Sight } from '../../core/sight.ts'
import type { Hand } from '../../people/acting/kit.ts'
import { Performer } from '../../people/acting/performer.ts'
import { FACE_AT, PLACE_AT } from '../../people/draw/board.ts'
import { Crowd } from '../../people/draw/crowd.ts'
import { readFolk, type FolkMeta } from '../../people/draw/folk.ts'
import { makeLook, type Look, type Order } from '../../people/draw/wardrobe.ts'
import type { Floor } from '../../people/body/steps.ts'
import type { Tier } from '../../types.ts'
import { seeded } from '../../wings/math.ts'
import { span } from '../ways.ts'

const SEATS = 24
const NEAR = 6
const MIDDLE = 17
const REACH = 340
const SHADE: Record<Tier, number> = { low: 0, medium: 22, high: 34, ultra: 48 }
const FINE: Record<Tier, number> = { low: 0.5, medium: 0.8, high: 1, ultra: 1.4 }
const HIPS = 0.6
const KIT = 26
const HANDS: Hand[] = ['open', 'fist', 'point']
const LEFT = /^(hat:|gear:cloak|gear:satchel)/
const flat: Floor = (foot, body) => {
  foot.toY = body.y
}
const calm = () => null

export class Guest {
  readonly look: Look
  readonly actor: Performer
  readonly names: string[]
  readonly kit = new Uint8Array(KIT)
  worn = 0
  count = 0
  row = -1
  level = 1
  seen = -99
  lag = 0
  away = 0

  constructor(order: Order, seed: number, bare = true) {
    this.look = makeLook({ pose: 'sitGround', ...order }, seeded(seed * 7919 + 13))
    if (bare) {
      this.look.parts = this.look.parts.filter((part) => !LEFT.test(part))
      this.look.hat = true
    }
    this.names = this.look.parts
    this.actor = new Performer(this.look, seeded(seed)())
  }
}

export class Crew {
  readonly crowd: Crowd
  readonly parts: Map<string, number>
  readonly sight = new Sight()
  drawn = 0
  shaded = false
  #ctx: Ctx
  #tick = 0
  #zoom = 1
  #hands = new Map<Hand, readonly [number, number]>()
  #held = new Set<Guest>()
  #rows = Array.from({ length: SEATS }, (_, i) => SEATS - 1 - i)

  static async open(ctx: Ctx, parent: Group, lender: Crowd | null) {
    const meta = await ctx.assets.json<FolkMeta>('people/folk.json')
    const shadows = SHADE[ctx.quality.tier] > 0
    const crowd = lender ? lender.twin(SEATS, parent, shadows) : await Crowd.create(readFolk(meta, await ctx.assets.binary('people/folk.bin')), SEATS, parent, shadows, calm as () => null)
    return new Crew(ctx, crowd, new Map(meta.parts.map((name, i) => [name, i])))
  }

  constructor(ctx: Ctx, crowd: Crowd, parts: Map<string, number>) {
    this.#ctx = ctx
    this.crowd = crowd
    this.parts = parts
    crowd.mesh.name = 'riders'
    for (const hand of HANDS) this.#hands.set(hand, [parts.get(`hand:${hand}R`)!, parts.get(`hand:${hand}L`)!])
  }

  begin() {
    const { camera } = this.#ctx
    this.#tick++
    this.#zoom = Math.tan((camera.fov * Math.PI) / 360) / 0.4142 / FINE[this.#ctx.quality.tier]
    this.sight.aim(camera)
    this.drawn = 0
    this.shaded = false
    this.crowd.begin()
  }

  #dress(guest: Guest) {
    const row = this.#rows.pop()
    if (row === undefined) return false
    guest.row = row
    guest.worn = 0
    for (const name of guest.names) {
      const part = this.parts.get(name)
      if (part !== undefined && guest.worn < KIT - 4) guest.kit[guest.worn++] = part
    }
    const { look } = guest
    this.crowd.board.dress(row, look.tones, look.pattern, look.hat)
    guest.actor.settle()
    this.#held.add(guest)
    return true
  }

  #pack(guest: Guest) {
    const { actor, kit } = guest
    let count = guest.worn
    kit[count++] = this.#hands.get(actor.hands[0])![0]
    kit[count++] = this.#hands.get(actor.hands[1])![1]
    if (actor.item && actor.puppet.gripSize > 0.02) {
      const item = this.parts.get(actor.item)
      if (item !== undefined) kit[count++] = item
    }
    if (actor.emote && actor.puppet.halo > 0.02) {
      const emote = this.parts.get(`emote:${actor.emote}`)
      if (emote !== undefined) kit[count++] = emote
    }
    guest.count = count
  }

  draw(guest: Guest, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, dt: number) {
    const { actor } = guest
    const { position } = this.#ctx.camera
    const away = span(x - position.x, y - position.y, z - position.z)
    const shade = away < SHADE[this.#ctx.quality.tier]
    guest.away = away
    guest.lag += dt
    if (away > REACH || !this.sight.sees(x, y + 0.4, z, shade ? 6 : 1.5)) return false
    const fresh = guest.row < 0 || this.#tick - guest.seen > 1
    if (guest.row < 0 && !this.#dress(guest)) return false
    guest.seen = this.#tick
    this.drawn++
    if (shade) this.shaded = true
    const far = away * this.#zoom
    guest.level = far < NEAR * (guest.level === 0 ? 1.08 : 0.95) ? 0 : far < MIDDLE * (guest.level <= 1 ? 1.05 : 0.96) ? 1 : 2
    const { board } = this.crowd
    const { data } = board
    const start = board.start(guest.row)
    actor.yaw = yaw
    actor.flip = -pitch
    actor.roll = -roll
    actor.x = x
    actor.y = y - 0.7
    actor.z = z
    const every = far > 110 ? 4 : far > 60 ? 3 : far > 28 ? 2 : 1
    if (fresh || (this.#tick + guest.row) % every === 0) {
      actor.update(Math.min(0.1, guest.lag), flat, guest.level > 1)
      guest.lag = 0
      actor.write(data, start)
      data.set(actor.expression(), start + FACE_AT * 4)
      this.#pack(guest)
    }
    const at = start + PLACE_AT * 4
    data[at] = x - data[start + 1] * HIPS - data[start + 3]
    data[at + 1] = y - data[start + 5] * HIPS - data[start + 7]
    data[at + 2] = z - data[start + 9] * HIPS - data[start + 11]
    data[at + 3] = shade ? 1 : 0
    data[at + 6] = 0
    data[at + 7] = 1
    this.crowd.push(guest.row, guest.level, guest.kit, guest.count)
    return true
  }

  spot(guest: Guest, bone: number, x: number, y: number, z: number, out: Float32Array) {
    const { board } = this.crowd
    const { data } = board
    const start = board.start(guest.row)
    const at = start + PLACE_AT * 4
    const o = start + bone * 12
    for (let i = 0; i < 3; i++) out[i] = data[at + i] + data[o + i * 4] * x + data[o + i * 4 + 1] * y + data[o + i * 4 + 2] * z + data[o + i * 4 + 3]
    return out
  }

  turn(guest: Guest, bone: number, out: Float32Array) {
    const { board } = this.crowd
    const { data } = board
    const o = board.start(guest.row) + bone * 12
    const a = 1 / (span(data[o], data[o + 4], data[o + 8]) || 1)
    const b = 1 / (span(data[o + 1], data[o + 5], data[o + 9]) || 1)
    const c = 1 / (span(data[o + 2], data[o + 6], data[o + 10]) || 1)
    const m00 = data[o] * a
    const m10 = data[o + 4] * a
    const m20 = data[o + 8] * a
    const m01 = data[o + 1] * b
    const m11 = data[o + 5] * b
    const m21 = data[o + 9] * b
    const m02 = data[o + 2] * c
    const m12 = data[o + 6] * c
    const m22 = data[o + 10] * c
    const w = Math.sqrt(Math.max(0, 1 + m00 + m11 + m22)) / 2
    const x = Math.sqrt(Math.max(0, 1 + m00 - m11 - m22)) / 2
    const y = Math.sqrt(Math.max(0, 1 - m00 + m11 - m22)) / 2
    const z = Math.sqrt(Math.max(0, 1 - m00 - m11 + m22)) / 2
    out[0] = m21 - m12 < 0 ? -x : x
    out[1] = m02 - m20 < 0 ? -y : y
    out[2] = m10 - m01 < 0 ? -z : z
    out[3] = w
    return 1 / b
  }

  end() {
    if (this.#tick % 24 === 0) {
      for (const guest of this.#held) {
        if (this.#tick - guest.seen < 24) continue
        this.#rows.push(guest.row)
        guest.row = -1
        this.#held.delete(guest)
      }
    }
    this.crowd.end()
    this.crowd.mesh.castShadow = this.shaded
    if (this.crowd.chunks) this.crowd.board.flush()
  }

  dispose() {
    this.crowd.dispose()
  }
}
