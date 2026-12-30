import { Vector3, type Group, type Material } from 'three/webgpu'
import { uniform } from 'three/tsl'
import type { Ctx } from '../../core/context.ts'
import { Sight } from '../../core/sight.ts'
import { Flock } from '../../life/draw/flock.ts'
import type { Beast, Zoo } from '../../life/draw/zoo.ts'
import { Puppet } from '../../life/skin/puppet.ts'
import { Rig } from '../../life/skin/rig.ts'
import type { Tier } from '../../types.ts'
import { attitude, clamp, rotate } from '../math.ts'
import { LOOKS_AT, Loom, PLACE_AT, SPIN_AT, TONES_AT } from './board.ts'
import type { Kin } from './coats.ts'
import type { Extra, Pose } from './extra.ts'
import { createSkin } from './hide.ts'
import { openFlock } from './packs.ts'

const ROWS: Record<Tier, number> = { low: 46, medium: 64, high: 80, ultra: 100 }
const CLOSE: Record<Tier, number> = { low: 0.45, medium: 0.75, high: 1, ultra: 1.4 }
const SHADE: Record<Tier, number> = { low: 0, medium: 40, high: 65, ultra: 90 }
const REACH: Record<Kin, number> = { gull: 330, dove: 170, toucan: 220, macaw: 300, owl: 190, goose: 620, penguin: 190, dolphin: 420, whale: 760, turtle: 130, dragon: 1500, brasa: 900, breu: 1600, ilheu: 1500, marulho: 1500, fossa: 1500, coal: 700, net: 260, crag: 900 }
const CAST: Partial<Record<Kin, number>> = { dragon: 3.4, brasa: 2, breu: 3, ilheu: 4.5, marulho: 4.5, fossa: 4.5 }
const CLOSER: Partial<Record<Kin, number>> = { ilheu: 230, breu: 170, marulho: 190, fossa: 190 }
const NEVER: Partial<Record<Kin, number>> = { ilheu: 125 }
const REST = 24

interface Cast extends Beast {
  puppet: Puppet
  girth: number
  long: number
}

const spin = new Float32Array(4)
const place = new Float32Array(4)
let puppetOf: Puppet | null = null

export class Stage {
  readonly flock: Flock
  readonly casts = new Map<Kin, Cast>()
  readonly sight = new Sight()
  readonly board: Loom
  readonly root: Group
  readonly zoo: Zoo<Kin>
  readonly veil = uniform(new Vector3(0, 0, -8))
  #ctx: Ctx
  #tick = 0
  #zoom = 1
  #held = new Set<Extra>()

  static async open(ctx: Ctx, parent: Group) {
    return new Stage(ctx, await openFlock(ctx.assets), parent)
  }

  private constructor(ctx: Ctx, zoo: Zoo<Kin>, parent: Group) {
    const { tier } = ctx.quality
    this.#ctx = ctx
    this.zoo = zoo
    this.root = parent
    this.board = new Loom(ROWS[tier])
    this.flock = new Flock(zoo, this.board, parent, SHADE[tier] > 0, 5120)
    ;(this.flock.mesh.material as Material).dispose()
    this.flock.mesh.material = createSkin(this.board, zoo, this.veil)
    this.flock.mesh.name = 'wings'
    for (const [kin, beast] of Object.entries(zoo.meta.species) as [Kin, Beast][]) {
      const { box } = beast
      this.casts.set(kin, { ...beast, puppet: new Puppet(new Rig(kin, beast)), girth: Math.hypot(Math.max(-box[0], box[3]), Math.max(-box[1], box[4]), Math.max(-box[2], box[5])), long: box[5] - box[2] })
    }
  }

  bones<T extends string>(kin: Kin, names: readonly T[]) {
    const { rig } = this.casts.get(kin)!.puppet
    return Object.fromEntries(names.map((name) => [name, rig.index(name)])) as Record<T, number>
  }

  begin() {
    const { camera } = this.#ctx
    this.#tick++
    this.#zoom = Math.tan((camera.fov * Math.PI) / 360) / 0.4142
    this.sight.aim(camera)
    const { position } = this.#ctx.car
    const e = camera.matrixWorld.elements
    const x = position.x - e[12]
    const y = position.y - e[13]
    const z = position.z - e[14]
    this.veil.value.set(x * e[0] + y * e[1] + z * e[2], x * e[4] + y * e[5] + z * e[6], x * e[8] + y * e[9] + z * e[10])
    this.flock.begin()
  }

  draw(extra: Extra, x: number, y: number, z: number, size: number, yaw: number, pitch: number, roll: number, pose: Pose) {
    const cast = this.casts.get(extra.kin)!
    const { position } = this.#ctx.camera
    const { tier } = this.#ctx.quality
    const away = Math.hypot(x - position.x, y - position.y, z - position.z)
    const reach = extra.reach || REACH[extra.kin]
    const fade = clamp((reach - away) / (reach * 0.08), 0, 1)
    const shade = SHADE[tier] * (CAST[extra.kin] ?? 1)
    if (fade <= 0 || (!extra.force && !this.sight.sees(x, y, z, cast.girth * size + (away < shade ? 9 : 0.5)))) return false
    if (extra.signs) extra.row = this.board.own
    else if (extra.row < 0) {
      extra.row = this.board.take(extra.tones)
      if (extra.row < 0) return false
      this.#held.add(extra)
    }
    extra.seen = this.#tick
    extra.away = away * this.#zoom
    const near = Math.max(NEVER[extra.kin] ?? 0, (CLOSER[extra.kin] ?? 8 + cast.long * size * 11) * CLOSE[tier] * extra.close)
    extra.near = away * this.#zoom < near * (extra.near ? 1.08 : 0.94)
    const { data } = this.board
    const start = this.board.start(extra.row)
    if (extra.live && !extra.signs) data.set(extra.tones, start + TONES_AT * 4)
    const { puppet } = cast
    const { q } = puppet
    for (let i = 0; i < q.length; i++) q[i] = (i & 3) === 3 ? 1 : 0
    puppet.size.fill(1)
    pose(puppet)
    if (extra.signs) {
      puppet.solve(this.board.bones, 0)
      this.board.lay(extra.tones, extra.signs)
    } else puppet.solve(data, start)
    attitude(yaw, pitch, roll, spin)
    let at = start + PLACE_AT * 4
    data[at] = x
    data[at + 1] = y
    data[at + 2] = z
    data[at + 3] = size * fade
    at = start + SPIN_AT * 4
    for (let i = 0; i < 4; i++) data[at + i] = spin[i]
    at = start + LOOKS_AT * 4
    data[at] = extra.shut
    data[at + 1] = extra.line
    data[at + 2] = extra.wet
    data[at + 3] = away < shade ? 1 : 0
    const level = extra.near ? 0 : 1
    this.flock.push(extra.row, cast.parts.body[level])
    if (extra.crowned) this.flock.push(extra.row, cast.parts.crown[level])
    puppetOf = puppet
    place[0] = x
    place[1] = y
    place[2] = z
    place[3] = size
    return true
  }

  spot(bone: number, out: Float32Array | number[]) {
    puppetOf!.spot(bone, out)
    rotate(spin, 0, out[0] * place[3], out[1] * place[3], out[2] * place[3], out, 0)
    out[0] += place[0]
    out[1] += place[1]
    out[2] += place[2]
  }

  end() {
    if (this.#tick % REST === 0) {
      for (const extra of this.#held) {
        if (this.#tick - extra.seen < REST) continue
        this.board.release(extra.row)
        extra.row = -1
        this.#held.delete(extra)
      }
    }
    this.flock.end()
    if (this.flock.chunks) this.board.flush()
  }

  dispose() {
    this.flock.dispose()
    this.board.dispose()
  }
}
