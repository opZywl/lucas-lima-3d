import * as THREE from 'three/webgpu'
import type { Biome } from '../../biomes/biome'
import type { ScreenData } from '../../biomes/data'
import type { Ctx } from '../../core/context'
import { carousel } from '../../portfolio/carousel'
import { dataUrl } from '../../portfolio/data'
import type { Lang, Portfolio, Tier } from '../../types'
import { clamp, mashText, num, ramp } from '../random'
import { looseSeat, type Ask, type Seat } from '../surface/field'
import { Easel, Shift, type Board, type Sheet } from './boards'
import { BoardInk, type Finish } from './material'
import type { Painted } from './painter'
import { panelOf, styleOf, type Wording } from './panels'
import type { Studio } from './studio'

const SLOTS: Record<Tier, number> = { low: 3, medium: 4, high: 6, ultra: 8 }
export const NEAR: Record<Tier, [number, number]> = { low: [768, 480], medium: [1024, 640], high: [1024, 640], ultra: [1024, 640] }
export const FAR: Record<Tier, [number, number]> = { low: [192, 120], medium: [256, 160], high: [256, 160], ultra: [256, 160] }
const NEAR_IN = 0.16
const NEAR_OUT = 0.12
const FAR_IN = 0.008
const FAR_FULL = 0.024
const SEEN = 0.0035
const FADE_IN = 0.35
const FADE_OUT = 0.25
const CLOSE = 0.4
const OPEN = 0.9
const BRIGHTER = 0.22
const LIMIT = 2.8
const DARK_CARD = 0.06
const AT_ONCE = 2
const NOTHING = [0, 0, 0, 0]

interface Wall {
  id: string
  far: THREE.DataArrayTexture
  sheets: Sheet[]
  center: THREE.Vector3
  radius: number
  reach: number
}

interface Arrival {
  board: Board
  version: number
  full: boolean
  slot: number
  painted: Painted
}

function stack([width, height]: [number, number], layers: number, anisotropy: number) {
  const texture = new THREE.DataArrayTexture(new Uint8Array(width * height * 4 * layers), width, height, layers)
  texture.format = THREE.RGBAFormat
  texture.type = THREE.UnsignedByteType
  texture.colorSpace = THREE.SRGBColorSpace
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping
  texture.generateMipmaps = true
  texture.anisotropy = anisotropy
  texture.needsUpdate = true
  return texture
}

function lay(texture: THREE.DataArrayTexture, layer: number, pixels: ArrayBuffer) {
  const data = texture.image.data as Uint8Array
  data.set(new Uint8Array(pixels), layer * pixels.byteLength)
  texture.addLayerUpdate(layer)
  texture.needsUpdate = true
}

export class Screens {
  readonly #ctx: Ctx
  readonly #studio: Studio
  readonly #ink: BoardInk
  readonly #words: Wording
  readonly #walls: Wall[] = []
  readonly #boards: Board[] = []
  readonly #near: THREE.DataArrayTexture
  readonly #slots: (Board | null)[]
  readonly #arrivals: Arrival[] = []
  #portfolio: Portfolio
  #lang: Lang
  #ticket = 0
  #jobs = 0
  uploads = 0

  constructor(ctx: Ctx, studio: Studio, noise: THREE.Texture, words: Wording, portfolio: Portfolio, lang: Lang) {
    this.#ctx = ctx
    this.#studio = studio
    this.#words = words
    this.#portfolio = portfolio
    carousel.total = portfolio.projects.length
    this.#lang = lang
    const { tier } = ctx.quality
    this.#slots = new Array(SLOTS[tier]).fill(null)
    this.#near = stack(NEAR[tier], SLOTS[tier], 8)
    this.#ink = new BoardInk(this.#near, stack([4, 4], 2, 4), noise)
  }

  get count() {
    return this.#boards.length
  }

  get sharp() {
    return this.#slots.filter(Boolean).length
  }

  get bytes() {
    const size = (texture: THREE.DataArrayTexture) => ((texture.image.data as Uint8Array).byteLength * 4) / 3
    return Math.round(this.#walls.reduce((sum, wall) => sum + size(wall.far), size(this.#near)))
  }

  get settled() {
    return !this.#jobs && !this.#arrivals.length && this.#boards.every((board) => board.shift === Shift.steady || board.score < FAR_IN)
  }

  #compose(board: Board) {
    const data = board.data as ScreenData
    const panel = panelOf(data.kind === 'project' && data.index !== undefined ? { ...data, index: carousel.at(Number(data.index)) } : data, this.#portfolio, this.#lang, this.#words)
    board.panel = panel
    board.picture = panel.picture ? new URL(dataUrl(panel.picture), location.href).href : ''
    board.print = JSON.stringify(panel)
  }

  boards(list: Partial<ScreenData>[]): Board[] {
    return list.map((data) => {
      const at = data.at ?? [0, 0, 0]
      const width = clamp(num(data.width, 2), 0.2, 60)
      const height = clamp(num(data.height, 1.2), 0.2, 60)
      const board: Board = {
        data: { ...data, at },
        id: this.#ticket++,
        width,
        height,
        span: Math.max(width, height),
        seed: mashText(`${at.join()}|${data.kind}|${data.index ?? data.id ?? ''}`),
        style: 'led',
        panel: null!,
        picture: '',
        print: '',
        seat: null,
        middle: new THREE.Vector3(),
        front: new THREE.Vector3(),
        sheet: null,
        first: 0,
        count: 0,
        layer: 0,
        slot: -1,
        score: 0,
        chosen: false,
        version: 1,
        shown: 0,
        far: 0,
        full: false,
        near: 0,
        busy: false,
        blend: 0,
        phase: 1,
        shift: Shift.waiting,
        boost: 1,
        ease: 1
      }
      this.#compose(board)
      board.style = styleOf(board.data as ScreenData, board.panel.kind)
      return board
    })
  }

  asks(boards: Board[]): Ask[] {
    return boards.map(({ data, width, height, style }) => {
      const led = style === 'led'
      return { at: data.at!, yaw: num(data.yaw, 0), pitch: num(data.pitch, 0), from: -width / 2, to: width / 2, height, cell: led ? clamp(Math.min(width, height) / 12, 0.08, 0.3) : 0.02, most: led ? 900 : 14000 }
    })
  }

  async add(biome: Biome, boards: Board[], seats: Seat[], warm: (object: THREE.Object3D) => Promise<unknown>) {
    if (!boards.length) return
    for (const { data } of boards) if (data.kind === 'project') carousel.slots = Math.max(carousel.slots, Number(data.index ?? 0) + 1)
    const { tier } = this.#ctx.quality
    const far = stack(FAR[tier], boards.length, 4)
    const wall: Wall = { id: biome.id, far, sheets: [], center: new THREE.Vector3(), radius: 0, reach: 0 }
    const easels = new Map<Finish, Easel>()
    boards.forEach((board, i) => {
      const seat = seats[i]
      const { origin, axes, top } = seat
      board.seat = seat
      if (board.style === 'wood' && seat.pale) board.style = 'stain'
      board.layer = i
      board.front.fromArray(axes.front)
      board.middle.fromArray(origin).addScaledVector(board.front, top)
      const key = board.style === 'led' ? 'led' : seat.baked ? 'baked' : 'lit'
      const easel = easels.get(key) ?? new Easel()
      easels.set(key, easel)
      easel.add(board)
      wall.reach = Math.max(wall.reach, board.span / SEEN)
    })
    const group = new THREE.Group()
    group.name = `screens ${biome.id}`
    group.matrixAutoUpdate = false
    for (const [key, easel] of easels) {
      const sheet = easel.build(this.#ink.get(key), `screens/${biome.id}/${key}`, key !== 'led')
      sheet.mesh.userData.far = far
      for (const board of sheet.boards) this.#write(board)
      wall.sheets.push(sheet)
      group.add(sheet.mesh)
    }
    const box = new THREE.Box3()
    for (const board of boards) box.expandByPoint(board.middle)
    box.getCenter(wall.center)
    wall.radius = box.getSize(new THREE.Vector3()).length() / 2
    await warm(group)
    this.#ctx.scene.add(group)
    this.#walls.push(wall)
    this.#boards.push(...boards)
  }

  rehearse() {
    return (['led', 'lit', 'baked'] as const).map((finish) => {
      const [board] = this.boards([{ width: 1, height: 1 }])
      board.seat = looseSeat([0, 0, 0], 0, 0, finish === 'baked')
      if (finish === 'led') board.style = 'led'
      else if (board.style === 'led') board.style = 'paper'
      const easel = new Easel()
      easel.add(board)
      return easel.build(this.#ink.get(finish), `rehearsal ${finish}`, finish !== 'led').mesh
    })
  }

  set lang(lang: Lang) {
    if (lang === this.#lang) return
    this.#lang = lang
    this.refresh()
  }

  set portfolio(portfolio: Portfolio) {
    this.#portfolio = portfolio
    carousel.total = portfolio.projects.length
    this.refresh()
  }

  refresh() {
    for (const board of this.#boards) {
      const before = board.print
      this.#compose(board)
      if (before === board.print) continue
      board.version++
      if (board.shown && board.shift !== Shift.waiting) board.shift = Shift.closing
    }
  }

  #write(board: Board) {
    const { sheet, first, count, slot, blend, phase } = board
    const boost = board.boost * board.ease
    const { live } = sheet!
    const values = live.array as Float32Array
    const wipe = board.shift === Shift.steady ? 0 : phase
    const at = first * 4
    if (values[at] === slot && values[at + 1] === blend && values[at + 2] === wipe && Math.abs(values[at + 3] - boost) < 0.004) return
    for (let i = at; i < at + count * 4; i += 4) {
      values[i] = slot
      values[i + 1] = blend
      values[i + 2] = wipe
      values[i + 3] = boost
    }
    live.needsUpdate = true
  }

  #frame({ sheet, first, count }: Board, painted: Painted) {
    const { frame } = sheet!
    const values = frame.array as Float32Array
    const [x, y, w, h] = painted.frame ?? NOTHING
    for (let i = first * 4; i < (first + count) * 4; i += 4) {
      values[i] = x
      values[i + 1] = y
      values[i + 2] = w
      values[i + 3] = h
    }
    frame.needsUpdate = true
  }

  #judge(eye: THREE.Vector3, car: THREE.Vector3, dt: number) {
    for (const board of this.#boards) {
      const { middle, front, span } = board
      const dx = eye.x - middle.x
      const dy = eye.y - middle.y
      const dz = eye.z - middle.z
      const away = Math.hypot(dx, dy, dz)
      const facing = (dx * front.x + dy * front.y + dz * front.z) / Math.max(away, 0.01)
      board.score = facing > -0.02 ? (span * (0.3 + 0.7 * clamp(facing, 0, 1))) / Math.max(away, 1) : 0
      const near = 1 + BRIGHTER * ramp(34, 12, Math.hypot(car.x - middle.x, car.z - middle.z))
      board.boost += (near - board.boost) * Math.min(1, dt * 1.6)
      board.chosen = false
    }
    for (let i = 0; i < this.#slots.length; i++) {
      let best: Board | null = null
      let most = 0
      for (const board of this.#boards) {
        if (board.chosen || board.score < (board.slot < 0 ? NEAR_IN : NEAR_OUT)) continue
        const rank = board.score * (board.slot < 0 ? 1 : 1.25)
        if (rank > most) {
          most = rank
          best = board
        }
      }
      if (!best) break
      best.chosen = true
    }
  }

  #seatNear() {
    const slots = this.#slots
    for (let i = 0; i < slots.length; i++) {
      const owner = slots[i]
      if (!owner || owner.chosen || owner.blend > 0 || owner.busy) continue
      owner.slot = -1
      owner.near = 0
      slots[i] = null
    }
    for (const board of this.#boards) {
      if (!board.chosen || board.slot >= 0) continue
      const free = slots.indexOf(null)
      if (free < 0) return
      slots[free] = board
      board.slot = free
      board.near = 0
    }
  }

  #order() {
    if (this.#jobs >= AT_ONCE) return
    let best: Board | null = null
    let most = 0
    for (const board of this.#boards) {
      if (board.busy || board.score < FAR_IN) continue
      const sharp = board.chosen && board.slot >= 0 && board.near !== board.version
      const plain = board.far !== board.version
      const fuller = !board.full && board.score > FAR_FULL
      if (!sharp && !plain && !fuller) continue
      const rank = board.score * (plain && !board.far ? 6 : sharp ? 4 : 1)
      if (rank > most) {
        most = rank
        best = board
      }
    }
    if (best) this.#paint(best)
  }

  #paint(board: Board) {
    const { version, slot } = board
    const near = board.chosen && slot >= 0 && board.near !== version
    const full = !board.picture || near || board.score > FAR_FULL
    const far = board.far !== version || (full && !board.full)
    board.busy = true
    this.#jobs++
    void this.#studio
      .paint({ id: this.#ticket++, panel: board.panel, style: board.style, aspect: board.width / board.height, seed: board.seed, near, far, picture: full ? board.picture : '' })
      .then((painted) => {
        this.#jobs--
        if (painted && version === board.version) this.#arrivals.push({ board, version, full, slot, painted })
        else board.busy = false
      })
  }

  #receive() {
    let sharp = 0
    let small = 0
    for (let i = 0; i < this.#arrivals.length; i++) {
      const { board, version, full, slot, painted } = this.#arrivals[i]
      const stale = version !== board.version
      const changing = board.shown !== 0 && board.shown !== version
      if (!stale && changing && board.shift === Shift.closing) continue
      if (painted.near ? sharp > 0 : small > 2) continue
      this.#arrivals.splice(i--, 1)
      board.busy = false
      if (stale) continue
      if (painted.near && board.slot === slot && slot >= 0) {
        lay(this.#near, slot, painted.near)
        board.near = version
        sharp++
        this.uploads++
      }
      if (painted.far) {
        lay(this.#walls.find((wall) => wall.sheets.includes(board.sheet!))!.far, board.layer, painted.far)
        board.far = version
        board.full = full
        small++
      }
      this.#frame(board, painted)
      board.ease = 1 / (1 + LIMIT * Math.max(0, painted.glare - DARK_CARD))
      if (board.shown === version) continue
      board.shown = version
      board.shift = Shift.opening
      board.phase = 1
    }
  }

  update(dt: number, eye: THREE.Vector3, car: THREE.Vector3) {
    if (!this.#boards.length) return
    if (carousel.step(dt)) {
      this.refresh()
      this.#ctx.events.emit('turn')
    }
    this.#judge(eye, car, dt)
    this.#seatNear()
    this.#receive()
    this.#order()
    for (const board of this.#boards) {
      const sharp = board.chosen && board.slot >= 0 && board.near === board.shown && board.shown !== 0
      board.blend = clamp(board.blend + (sharp ? dt / FADE_IN : -dt / FADE_OUT), 0, 1)
      if (board.shift === Shift.closing) {
        if (board.phase >= 1) board.phase = 0
        board.phase = Math.min(1, board.phase + dt / CLOSE)
        if (board.phase >= 1) board.shift = Shift.waiting
      } else if (board.shift === Shift.opening) {
        board.phase += dt / OPEN
        if (board.phase >= 2) {
          board.phase = 0
          board.shift = Shift.steady
        }
      }
      this.#write(board)
    }
    for (const { sheets, center, radius, reach } of this.#walls) {
      const seen = eye.distanceTo(center) < reach + radius
      for (const { mesh } of sheets) mesh.visible = seen
    }
  }

  dispose() {
    for (const { sheets, far } of this.#walls) {
      for (const { mesh } of sheets) {
        mesh.removeFromParent()
        mesh.geometry.dispose()
      }
      far.dispose()
    }
    this.#near.dispose()
    this.#ink.dispose()
    this.#walls.length = 0
    this.#boards.length = 0
  }
}
