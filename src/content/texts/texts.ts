import * as THREE from 'three/webgpu'
import type { Biome } from '../../biomes/biome'
import type { TextData } from '../../biomes/data'
import type { Ctx } from '../../core/context'
import type { Lang, Portfolio } from '../../types'
import { mashText, num, ramp, words } from '../random'
import { axesOf, type Ask, type Seat } from '../surface/field'
import type { Rest } from '../surface/survey'
import type { Glyphs } from './glyphs'
import { textMaterial, type TextMaterial } from './material'
import { LEADING, Sheet, type Align } from './sheet'
import { fitBlock, pick } from './words'

export type Reader = (key: string, lang: Lang) => string | null

interface Sign {
  data: Partial<TextData>
  size: number
  width: number | null
  align: Align
  ink: THREE.Color
  glow: number
  seed: number
  seat: Seat | null
}

interface Page {
  signs: Sign[]
  mesh: THREE.Mesh
  look: TextMaterial
  center: THREE.Vector3
  radius: number
  reach: number
}

interface Lettered {
  signs: Sign[]
  look: TextMaterial
  adopt: (geometry: THREE.BufferGeometry) => void
}

const LANGS: Lang[] = ['en', 'pt']
const SEEN = 230
const DIP = 0.16
const LARGEST = 60
const SMALLEST = 0.6
const MARGIN = 0.96

export class Texts {
  readonly #ctx: Ctx
  readonly #glyphs: Glyphs
  readonly #noise: THREE.Texture
  readonly #read: Reader
  readonly #pages: Page[] = []
  readonly #lettered: Lettered[] = []
  #lang: Lang
  #dip = 0
  #queue: (() => void)[] = []

  constructor(ctx: Ctx, glyphs: Glyphs, noise: THREE.Texture, lang: Lang, read: Reader) {
    this.#ctx = ctx
    this.#glyphs = glyphs
    this.#noise = noise
    this.#lang = lang
    this.#read = read
  }

  get fill() {
    return this.#glyphs.fill
  }

  signs(list: Partial<TextData>[]): Sign[] {
    return list.map((data) => {
      const ink = new THREE.Color()
      try {
        ink.setStyle(words(data.color, '#ffffff'))
      } catch {
        ink.set(0xffffff)
      }
      const align = data.align === 'left' || data.align === 'right' ? data.align : 'center'
      const at = data.at ?? [0, 0, 0]
      return {
        data,
        size: Math.min(LARGEST, Math.max(0.02, num(data.size, 0.4))),
        width: num(data.width, 0) > 0 ? num(data.width, 0) : null,
        align,
        ink,
        glow: Math.max(0, num(data.glow, 0)),
        seed: mashText(`${data.text ?? ''}|${data.key ?? ''}|${at.join()}`),
        seat: null
      }
    })
  }

  #say(sign: Sign, lang: Lang) {
    const { text, key } = sign.data
    const own = pick(words(text), lang)
    const found = key ? this.#read(key, lang) : null
    if (!found) return own
    const loud = own && own === own.toUpperCase() && own !== own.toLowerCase() ? found.toUpperCase() : found
    return own.endsWith('.') && !/[.!?]$/.test(loud) ? `${loud}.` : loud
  }

  #block(sign: Sign, lang: Lang) {
    const block = fitBlock(this.#say(sign, lang), sign.width === null ? null : sign.width / sign.size, this.#glyphs.measure)
    const room = this.#room(sign) / sign.size
    if (block.width <= room) return block
    const less = Math.max(SMALLEST, room / block.width)
    return { lines: block.lines, scale: block.scale * less, width: block.width * less }
  }

  #room({ seat, align }: Sign) {
    if (!seat?.span) return Infinity
    const [from, to] = seat.span
    const free = align === 'left' ? to : align === 'right' ? -from : Math.min(to, -from) * 2
    return free > 0 ? free * MARGIN : Infinity
  }

  async prepare(signs: Sign[], rest: Rest) {
    await this.#glyphs.prepare(signs.flatMap((sign) => LANGS.map((lang) => this.#say(sign, lang))), rest)
  }

  asks(signs: Sign[]): Ask[] {
    return signs.map((sign) => {
      let width = 0.1
      let height = sign.size
      for (const lang of LANGS) {
        const block = this.#block(sign, lang)
        width = Math.max(width, block.width * sign.size)
        height = Math.max(height, block.lines.length * LEADING * block.scale * sign.size)
      }
      const from = sign.align === 'left' ? 0 : sign.align === 'right' ? -width : -width / 2
      return { at: sign.data.at ?? [0, 0, 0], yaw: num(sign.data.yaw, 0), pitch: num(sign.data.pitch, 0), from, to: from + width, height, cell: Math.min(0.12, Math.max(0.035, sign.size * 0.1)) }
    })
  }

  async add(biome: Biome, signs: Sign[], seats: Seat[], warm: (object: THREE.Object3D) => Promise<unknown>) {
    signs.forEach((sign, i) => (sign.seat = seats[i]))
    for (const baked of [false, true]) {
      const own = signs.filter((sign) => sign.seat!.baked === baked)
      if (!own.length) continue
      const look = textMaterial({ atlas: this.#glyphs.texture, noise: this.#noise, baked })
      const geometry = this.#print(own, this.#lang)
      const mesh = new THREE.Mesh(geometry, look.material)
      mesh.name = `texts/${biome.id}/${baked ? 'baked' : 'lit'}`
      mesh.receiveShadow = true
      mesh.matrixAutoUpdate = false
      mesh.renderOrder = 3
      const { center, radius } = geometry.boundingSphere!
      const page: Page = { signs: own, mesh, look, center: center.clone(), radius, reach: own.reduce((most, sign) => Math.max(most, sign.size), 0) * SEEN }
      await warm(mesh)
      this.#ctx.scene.add(mesh)
      this.#pages.push(page)
    }
  }

  letter(signs: Sign[], seats: Seat[] | null): { geometry: THREE.BufferGeometry; material: THREE.Material; follow: (adopt: (geometry: THREE.BufferGeometry) => void) => void } {
    signs.forEach((sign, i) => {
      const at = sign.data.at ?? [0, 0, 0]
      sign.seat = seats?.[i] ?? {
        origin: [at[0], at[1], at[2]],
        axes: axesOf(num(sign.data.yaw, 0), num(sign.data.pitch, 0)),
        flipped: false,
        found: false,
        baked: false,
        matter: 'wood',
        pale: false,
        span: null,
        columns: 2,
        rows: 2,
        width: 1,
        height: 1,
        relief: 0,
        top: 0,
        peak: 0,
        lift: new Float32Array(4),
        light: new Float32Array(16).fill(1)
      }
    })
    const look = textMaterial({ atlas: this.#glyphs.texture, noise: this.#noise, baked: false })
    return {
      geometry: this.#print(signs, this.#lang),
      material: look.material,
      follow: (adopt) => this.#lettered.push({ signs, look, adopt })
    }
  }

  #print(signs: Sign[], lang: Lang) {
    const sheet = new Sheet()
    for (const sign of signs) sheet.add(this.#glyphs, { block: this.#block(sign, lang), size: sign.size, align: sign.align, seat: sign.seat!, ink: sign.ink, glow: sign.glow, seed: sign.seed })
    return sheet.build()
  }

  set lang(lang: Lang) {
    if (lang === this.#lang) return
    this.#lang = lang
    this.refresh()
  }

  refresh() {
    this.#dip = Math.max(this.#dip, 1e-4)
    this.#queue = [
      ...this.#pages.map((page) => () => {
        const old = page.mesh.geometry
        page.mesh.geometry = this.#print(page.signs, this.#lang)
        page.center.copy(page.mesh.geometry.boundingSphere!.center)
        page.radius = page.mesh.geometry.boundingSphere!.radius
        old.dispose()
      }),
      ...this.#lettered.map((page) => () => page.adopt(this.#print(page.signs, this.#lang)))
    ]
  }

  update(dt: number, eye: THREE.Vector3) {
    for (const page of this.#pages) page.mesh.visible = eye.distanceTo(page.center) < page.reach + page.radius
    if (!this.#dip) return
    const before = this.#dip
    if (before < DIP || !this.#queue.length) this.#dip += Math.min(dt, 0.05)
    if (this.#dip >= DIP && this.#queue.length) {
      this.#dip = DIP
      this.#queue.shift()!()
    }
    const level = this.#dip <= DIP ? 1 - ramp(0, DIP, this.#dip) : ramp(DIP, DIP * 2.6, this.#dip)
    for (const page of this.#pages) page.look.shown.value = level
    for (const page of this.#lettered) page.look.shown.value = level
    if (this.#dip >= DIP * 2.6) this.#dip = 0
  }

  dispose() {
    for (const { mesh, look } of this.#pages) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
      look.material.dispose()
    }
    for (const { look } of this.#lettered) look.material.dispose()
    this.#pages.length = 0
    this.#lettered.length = 0
  }
}

export type { Sign }
