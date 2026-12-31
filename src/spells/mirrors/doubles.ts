import type { Group, Vector3 } from 'three/webgpu'
import * as tsl from 'three/tsl'
import type { Sight } from '../../core/sight.ts'
import { smooth } from '../../happenings/ease.ts'
import type { Hand, Performer } from '../../people/acting/index.ts'
import { BONE, BONES } from '../../people/body/bones.ts'
import { COLUMNS, FACE_AT, PLACE_AT } from '../../people/draw/board.ts'
import type { Crowd } from '../../people/draw/crowd.ts'
import type { Look } from '../../people/draw/wardrobe.ts'
import type { Person } from '../../people/mind/person.ts'
import type { People } from '../../people/people.ts'
import type { BiomeId } from '../../types.ts'
import { fitting, type Fitting } from './look.ts'
import type { Pane } from './pane.ts'
import type { Portal } from './portal.ts'

const { Fn, attribute, int, ivec2, positionWorld, textureLoad, varyingProperty } = tsl as any

const REACH = 7.6
const LOOSE = 1.4
const SIGHT = 46
const NEAR = 9
const FADE = 0.4
const KIT = 26
const FACE = 12
const GLOW = 0.42
const SPIN = 2.3
const PALM = [0.59, 1.055]
const HANDS: Hand[] = ['open', 'fist', 'point']
const TOUR: BiomeId[] = ['natal', 'praia', 'serra', 'lucas']
const PROPS: Record<BiomeId, Prop> = {
  natal: { name: 'item:snowball', size: 1.5, up: 0.05, pitch: 0, left: true },
  praia: { name: 'item:icecream', size: 1.35, up: 0.1, pitch: -0.12, left: true },
  serra: { name: 'item:stick', size: 1, up: 0, pitch: 0.95, left: true },
  lucas: { name: 'item:phone', size: 1.5, up: 0.06, pitch: 0.1, left: true },
  mistico: { name: 'item:cup', size: 1.35, up: 0.04, pitch: 0, left: true }
}

export interface Prop {
  name: string
  size: number
  up: number
  pitch: number
  left: boolean
}

export interface Twin {
  person: Person | null
  pane: number
  biome: BiomeId | null
  fit: Fitting | null
  worn: Look | null
  veil: number
  level: number
  kit: Uint8Array
  base: number
  count: number
  turn: number
  own: Performer | null
  free: number
  held: Prop | null
}

const blank = (): Twin => ({ person: null, pane: 0, biome: null, fit: null, worn: null, veil: 0, level: 1, kit: new Uint8Array(KIT), base: 0, count: 0, turn: 0, own: null, free: 0, held: null })

export class Doubles {
  readonly crowd: Crowd
  readonly twins: Twin[]
  readonly open: Uint8Array
  #panes: readonly Pane[]
  #parts: Map<string, number>
  #hands = new Map<Hand, [number, number]>()
  #emotes = new Map<string, number>()
  #stale = true
  #spot = { x: 0, y: 0, z: 0 }
  #rows = new Float32Array(COLUMNS * 4)

  constructor(source: Crowd, parts: Map<string, number>, panes: readonly Pane[], portal: Portal, capacity: number, parent: Group) {
    this.crowd = source.twin(capacity, parent, false)
    this.#panes = panes
    this.#parts = parts
    this.open = new Uint8Array(panes.length)
    this.twins = Array.from({ length: capacity }, blank)
    for (const hand of HANDS) this.#hands.set(hand, [parts.get(`hand:${hand}R`)!, parts.get(`hand:${hand}L`)!])
    for (const [name, id] of parts) if (name.startsWith('emote:')) this.#emotes.set(name.slice(6), id)
    this.#bend(portal)
    this.crowd.warm()
  }

  #bend(portal: Portal) {
    const { mesh, board } = this.crowd
    const material = mesh.material as any
    const pane = (row: any) => int(textureLoad(board.texture, ivec2(int(PLACE_AT), int(row.add(0.5)))).w.add(0.5))
    const stood = material.positionNode
    material.positionNode = Fn(() => portal.squeeze(stood.toVar(), pane(attribute('who', 'vec2').x)))()
    material.maskNode = Fn(() => portal.through(positionWorld, pane(varyingProperty('vec4', 'v_trim').w)))()
    material.emissiveNode = material.emissiveNode.add(material.colorNode.rgb.mul(GLOW))
    mesh.name = 'mirror people'
    mesh.receiveShadow = false
  }

  get live() {
    return this.twins.reduce((sum, { person, worn }) => sum + (person && worn ? 1 : 0), 0)
  }

  #free(twin: Twin) {
    twin.person = twin.fit = twin.worn = twin.own = twin.held = null
    twin.veil = twin.free = 0
    this.#stale = true
  }

  hide() {
    if (!this.crowd.mesh.visible) return
    this.open.fill(0)
    for (const twin of this.twins) if (twin.person) this.#free(twin)
    this.crowd.begin()
    this.crowd.end()
  }

  #look(eye: Vector3, sight: Sight) {
    let any = false
    for (let i = 0; i < this.#panes.length; i++) {
      const pane = this.#panes[i]
      const [x, y, z] = pane.at
      const seen = pane.ahead(eye.x, eye.z) > 0.2 && Math.hypot(x - eye.x, z - eye.z) < SIGHT && sight.sees(x, y + pane.tall / 2, z, pane.tall * 0.65)
      this.open[i] = seen ? 1 : 0
      any ||= seen
    }
    return any
  }

  #meet(person: Person, index: number) {
    let spare: Twin | null = null
    for (const twin of this.twins) {
      if (twin.person === person && twin.pane === index) return
      if (!twin.person) spare ??= twin
    }
    if (!spare) return
    spare.person = person
    spare.pane = index
    spare.turn = -1
    this.#wish(spare, this.#panes[index].biome)
  }

  #wish(twin: Twin, biome: BiomeId | null) {
    const { id, actor } = twin.person!
    twin.biome = biome
    twin.fit = biome && fitting(actor.look, biome, id * 131 + twin.pane * 17)
  }

  #dress(twin: Twin, row: number) {
    if (twin.fit && !twin.fit.step()) return
    const look = twin.fit?.look ?? twin.person!.actor.look
    if (twin.worn === look) return
    twin.worn = look
    twin.base = twin.count = 0
    for (const name of look.parts) {
      const part = this.#parts.get(name)
      if (part !== undefined && twin.base < KIT - 4) twin.kit[twin.base++] = part
    }
    this.crowd.board.dress(row, look.tones, look.pattern, look.hat)
    this.#stale = true
  }

  #wear(twin: Twin, slot: number, part: number) {
    if (twin.kit[slot] === part) return
    twin.kit[slot] = part
    this.#stale = true
  }

  #pack(twin: Twin, { hands, item, emote, puppet }: Performer) {
    const own = !!item && puppet.gripSize > 0.02
    const prop = own ? null : twin.own ? twin.held : twin.biome && PROPS[twin.biome]
    let count = twin.base
    this.#wear(twin, count++, this.#hands.get(prop && !prop.left ? 'fist' : hands[0])![0])
    this.#wear(twin, count++, this.#hands.get(prop?.left ? 'fist' : hands[1])![1])
    if (own || prop) this.#wear(twin, count++, this.#parts.get(prop ? prop.name : item)!)
    if (emote && puppet.halo > 0.02) this.#wear(twin, count++, this.#emotes.get(emote)!)
    if (twin.count !== count) this.#stale = true
    twin.count = count
    return prop
  }

  #hold({ size, up, pitch, left }: Prop, tall: number) {
    const rows = this.#rows
    const hand = (left ? BONE.handL : BONE.handR) * 12
    const chest = BONE.chest * 12
    const prop = BONE.prop * 12
    const k = size * tall
    const back = Math.hypot(rows[chest + 2], rows[chest + 10]) || 1
    const c = (rows[chest + 10] / back) * k
    const s = (rows[chest + 2] / back) * k
    const sp = Math.sin(pitch)
    const cp = Math.cos(pitch)
    const palm = left ? -PALM[0] : PALM[0]
    rows[prop] = c
    rows[prop + 1] = s * sp
    rows[prop + 2] = s * cp
    rows[prop + 4] = 0
    rows[prop + 5] = k * cp
    rows[prop + 6] = -k * sp
    rows[prop + 8] = -s
    rows[prop + 9] = c * sp
    rows[prop + 10] = c * cp
    for (let i = 0; i < 12; i += 4) rows[prop + i + 3] = rows[hand + i] * palm + rows[hand + i + 1] * PALM[1] + rows[hand + i + 3]
    rows[prop + 7] += up * k
  }

  #pose(twin: Twin, from: Float32Array, start: number) {
    const rows = this.#rows
    const { own } = twin
    const { actor } = twin.person!
    const heel = twin.worn!.heel
    const at = PLACE_AT * 4
    const face = FACE_AT * 4
    const share = own ? smooth(twin.free) : 0
    if (own) {
      own.write(rows, 0)
      const now = own.expression()
      for (let i = 0; i < FACE; i++) rows[face + i] = now[i]
      rows[at] = own.x
      rows[at + 1] = own.y + heel
      rows[at + 2] = own.z
    }
    if (share < 1) {
      const rest = 1 - share
      for (let i = 0; i < BONES * 12; i++) rows[i] = rows[i] * share + from[start + i] * rest
      if (share < 0.5) for (let i = face; i < face + FACE; i++) rows[i] = from[start + i]
      rows[at] = rows[at] * share + from[start + at] * rest
      rows[at + 1] = rows[at + 1] * share + (from[start + at + 1] + heel - actor.look.heel) * rest
      rows[at + 2] = rows[at + 2] * share + from[start + at + 2] * rest
    }
    return share < 0.5 ? actor : own!
  }

  #write(twin: Twin, row: number, from: Float32Array, start: number) {
    const { data } = this.crowd.board
    const at = this.crowd.board.start(row)
    const rows = this.#rows
    const lead = this.#pose(twin, from, start)
    const prop = this.#pack(twin, lead)
    if (prop) this.#hold(prop, lead.look.shape.tall * lead.scale)
    const pane = this.#panes[twin.pane]
    pane.rows(rows, 0, data, at, BONES)
    for (let i = FACE_AT * 4; i < FACE_AT * 4 + FACE; i++) data[at + i] = rows[i]
    const here = PLACE_AT * 4
    const there = at + here
    const { x, y, z } = pane.spot(rows[here], rows[here + 1], rows[here + 2], this.#spot)
    data[there] = x
    data[there + 1] = y
    data[there + 2] = z
    data[there + 3] = twin.pane
    data[there + 6] = 0
    data[there + 7] = smooth(twin.veil) * from[start + here + 7]
  }

  update(dt: number, time: number, eye: Vector3, sight: Sight, people: People) {
    if (!this.#look(eye, sight)) return this.hide()
    const { crowd: source, mind } = people
    for (const person of mind.people) {
      if (!person.shown || person.row < 0) continue
      const { x, y, z } = person.actor
      for (let i = 0; i < this.#panes.length; i++) if (this.open[i] && this.#panes[i].faces(x, y, z, REACH, LOOSE)) this.#meet(person, i)
    }
    for (let row = 0; row < this.twins.length; row++) this.#mirror(this.twins[row], row, dt, time, eye, source)
    this.crowd.board.flush()
    if (!this.#stale) return
    this.#stale = false
    this.crowd.begin()
    for (let row = 0; row < this.twins.length; row++) {
      const { person, worn, level, kit, count } = this.twins[row]
      if (person && worn) this.crowd.push(row, level, kit, count)
    }
    this.crowd.end()
  }

  #mirror(twin: Twin, row: number, dt: number, time: number, eye: Vector3, source: Crowd) {
    const { person } = twin
    if (!person) return
    const pane = this.#panes[twin.pane]
    const { x, y, z, look } = person.actor
    if (!person.shown || person.row < 0 || !this.open[twin.pane] || (twin.fit && twin.fit.own !== look)) return this.#free(twin)
    if (pane.quirk === 'crack') this.#glitch(twin, time)
    this.#dress(twin, row)
    if (!twin.worn) return
    const stays = pane.faces(x, y, z, REACH + 0.6, LOOSE + 0.5)
    twin.veil = Math.min(1, twin.veil + ((stays ? 1 : -1) * dt) / FADE)
    if (twin.veil <= 0) return this.#free(twin)
    const level = person.level || (Math.hypot(x - eye.x, z - eye.z) < NEAR ? 0 : 1)
    if (level !== twin.level) this.#stale = true
    twin.level = level
    this.#write(twin, row, source.board.data, source.board.start(person.row))
  }

  #glitch(twin: Twin, time: number) {
    const turn = Math.floor(time / SPIN + twin.person!.id * 0.37)
    if (turn === twin.turn) return
    twin.turn = turn
    this.#wish(twin, TOUR[turn % TOUR.length])
  }

  dispose() {
    this.crowd.dispose()
  }
}
