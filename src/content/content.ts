import * as THREE from 'three/webgpu'
import type { Biome } from '../biomes/biome'
import type { Ctx } from '../core/context'
import type { Engine } from '../core/engine'
import { PATCHES } from '../core/assets'
import { rest } from '../core/rest'
import type { Physics } from '../physics/world'
import { dataUrl } from '../portfolio/data'
import type { BiomeId, Frame, Lang, Portfolio, Text } from '../types'
import { L, biomes, count, sections, titles } from '../ui/labels'
import { Shelter } from '../weather/shelter'
import { Loose } from './loose'
import { Surf, type Pixels } from './motion/surf'
import { Movers } from './movers'
import { Props } from './props'
import { FAR, NEAR, Screens } from './screens/screens'
import { Studio } from './screens/studio'
import { wordingOf } from './screens/wording'
import { uCalm } from './screens/material'
import { Sight } from './sight'
import { survey } from './surface/survey'
import { Glyphs } from './texts/glyphs'
import { lookup } from './texts/lookup'
import { Texts } from './texts/texts'

export interface ContentOptions {
  ctx: Ctx
  engine: Engine
  physics: Physics
  portfolio: Portfolio
  lang: Lang
  threaded?: boolean
}

const PROBING = 0.7
const SNOWY = new Set(['natal'])
const TOTALS = { projects: 'projects', certificates: 'certificates', downloads: 'downloads', links: 'socials', jobs: 'jobs' } as const

const absolute = (path: string) => new URL(dataUrl(path), document.baseURI).href

function pixelsOf(texture: THREE.Texture): Pixels {
  const image = texture.image as HTMLImageElement & { data?: ArrayLike<number> }
  const { width, height, data } = image
  if (data) return { width, height, data, flipped: texture.flipY }
  const pen = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!
  pen.drawImage(image, 0, 0)
  return { width, height, data: pen.getImageData(0, 0, width, height).data, flipped: texture.flipY }
}

export class Content {
  readonly texts: Texts
  readonly screens: Screens
  readonly movers: Movers
  readonly loose: Loose
  readonly props: Props
  readonly sea: (x: number, z: number, time: number) => number
  readonly times: Record<string, number> = {}
  readonly #engine: Engine
  readonly #sight = new Sight()
  readonly #studio: Studio
  readonly #off: (() => void)[]
  readonly #shelter: Shelter
  #portfolio: Portfolio

  static async create(options: ContentOptions): Promise<Content> {
    const { ctx, engine } = options
    const { layout } = engine
    const roads = Object.values(layout.roads).map(({ width, surface, points }) => ({ width, dirt: surface !== 'asphalt', points: points.flatMap((point) => [point[0], point[2]]) }))
    const { tier } = ctx.quality
    const setup = { font: absolute('fonts/space-grotesk.woff2'), near: NEAR[tier], far: FAR[tier], map: { image: absolute('terrain/map.webp'), size: layout.size, roads } }
    const [noise, shore, glyphs, studio] = await Promise.all([
      ctx.assets.planes(...PATCHES),
      ctx.assets.texture('terrain/shore.webp', { repeat: false, anisotropy: 1 }),
      Glyphs.create(),
      Studio.create(setup, options.threaded !== false)
    ])
    return new Content(options, noise, glyphs, studio, new Surf({ ...pixelsOf(shore), flipped: false }, pixelsOf(noise), layout.size))
  }

  private constructor({ ctx, engine, physics, portfolio, lang }: ContentOptions, noise: THREE.Texture, glyphs: Glyphs, studio: Studio, surf: Surf) {
    this.#engine = engine
    this.#portfolio = portfolio
    this.#studio = studio
    this.sea = (x, z, time) => {
      const level = ctx.ground.water(x, z)
      const height = engine.water.height(x, z, time)
      return level > 0.05 || level < -1e5 ? height : height + surf.height(x, z, time)
    }
    this.texts = new Texts(ctx, glyphs, noise, lang, (key, wanted) => this.#read(key, wanted))
    this.screens = new Screens(ctx, studio, noise, wordingOf(engine.layout), portfolio, lang)
    this.loose = new Loose(ctx, engine, physics)
    this.movers = new Movers(ctx, engine, physics, this.texts, this.sea)
    this.props = new Props(ctx, engine, physics, this.loose)
    const from = { x: 0, y: 0, z: 0 }
    const down = { x: 0, y: -1, z: 0 }
    this.#shelter = new Shelter(
      (x, y, z, reach) => {
        from.x = x
        from.y = y
        from.z = z
        return physics.cast(from, down, reach, 'camera')?.point.y ?? null
      },
      (x, z) => ctx.ground.height(x, z)
    )
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    this.#off = [
      ctx.events.on('language', ({ lang: next }) => {
        this.texts.lang = next
        this.screens.lang = next
      }),
      ctx.events.on('respawn', () => this.loose.tidy())
    ]
  }

  #read(key: string, lang: Lang): string | null {
    const [head, tail = ''] = key.split('.')
    const say = (text?: Text) => text?.[lang] || null
    if (head === 'title') return (titles as Record<string, Record<Lang, [string, string?]>>)[tail]?.[lang].filter(Boolean).join('\n') || null
    if (head === 'count') {
      const list = this.#portfolio[TOTALS[tail as keyof typeof TOTALS]]
      return list ? count[tail as keyof typeof TOTALS](list.length)[lang] : null
    }
    if (key in biomes) return say(biomes[key as BiomeId].name)
    if (key in sections) return say(sections[key as keyof typeof sections])?.toUpperCase() ?? null
    if (key in L) return say((L as Record<string, Text>)[key])
    return lookup(this.#portfolio, key)
  }

  rehearse(): THREE.Object3D {
    const group = new THREE.Group()
    group.add(...this.texts.rehearse(), ...this.screens.rehearse())
    return group
  }

  async add(biome: Biome): Promise<void> {
    const warm = (object: THREE.Object3D) => this.#engine.warm(object)
    const start = performance.now()
    const lap = (name: string) => () => {
      this.times[`${biome.id} ${name}`] = Math.round(performance.now() - start)
    }
    const signs = this.texts.signs(biome.data.texts ?? [])
    const boards = this.screens.boards(biome.data.screens ?? [])
    const tags = this.texts.signs((biome.data.movers ?? []).flatMap(({ texts }) => (Array.isArray(texts) ? texts : [])))
    await this.texts.prepare([...signs, ...tags], rest)
    lap('glyphs')()
    const seats = await survey(biome, this.#engine.materials.matter.names, [...this.texts.asks(signs), ...this.screens.asks(boards)], rest)
    lap('survey')()
    await Promise.all([
      this.texts.add(biome, signs, seats.slice(0, signs.length), warm).then(lap('texts')),
      this.screens.add(biome, boards, seats.slice(signs.length), warm).then(lap('screens')),
      this.movers.add(biome, rest).then(lap('movers')),
      this.loose.add(biome, rest).then(lap('loose')),
      this.props.add(biome, rest).then(lap('props'))
    ])
    if (SNOWY.has(biome.id)) this.#shelter.cover(biome.data.center[0], biome.data.center[2], biome.data.half * 2)
  }

  update(frame: Frame): void {
    const { ctx } = this.#engine
    this.#sight.aim(ctx.camera)
    this.texts.update(frame.dt, this.#sight.eye)
    this.screens.update(frame.dt, this.#sight.eye, ctx.car.position)
    this.movers.update(frame, this.#sight)
    this.loose.update(frame.dt, this.#sight)
    this.props.update(this.#sight)
    this.#shelter.work(PROBING)
  }

  set calm(value: boolean) {
    uCalm.value = value ? 0 : 1
    this.movers.calm = value
  }

  setPortfolio(portfolio: Portfolio): void {
    this.#portfolio = portfolio
    this.screens.portfolio = portfolio
    this.texts.refresh()
  }

  dispose(): void {
    for (const off of this.#off) off()
    this.texts.dispose()
    this.screens.dispose()
    this.movers.dispose()
    this.loose.dispose()
    this.props.dispose()
    this.#studio.dispose()
  }
}
