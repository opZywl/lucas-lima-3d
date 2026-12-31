import type { BiomeId } from '../types.ts'
import { asked, shelve } from './net.ts'
import { assetUrl } from './url.ts'

const LAND = ['terrain/relief.bin', 'terrain/floors.bin', 'terrain/soil_a.webp', 'terrain/soil_b.webp', 'terrain/soil_c.webp', 'terrain/sunlight.webp', 'tex/patches.webp', 'tex/strokes.webp', 'biomes/index.json', 'terrain/climate.webp', 'sky/puffs_a.webp', 'sky/puffs_b.webp', 'sky/puffs_shape.webp', 'tex/water.webp', 'terrain/shore.webp', 'car/toy.glb', 'car/boat.bin']
const LIFE = ['terrain/plants.json', 'terrain/plants.bin', 'vegetation/plants.glb', 'vegetation/shapes.webp', 'blast/letters.glb', 'blast/bombs.glb', 'blast/car.glb', 'blast/yeezy.glb']
const REGIONS = ['lucas', 'natal', 'praia', 'serra', 'caminhos', 'costa', 'mistico', 'vesper', 'trilhos', 'arcano']
const LIT = ['lucas', 'natal', 'mistico']
const NEARLY = 0.8

export const needs = (first: BiomeId) => ({
  land: [...LAND, ...REGIONS.map((id) => `biomes/${id}.json`)],
  home: [`biomes/${first}.glb`, ...(LIT.includes(first) ? [`biomes/light_${first}.webp`] : [])],
  soon: LIFE,
  crowd: ['people/folk.json', 'people/folk.bin', 'fx/emblem.webp'],
  near: ['biomes/caminhos_1.glb', 'biomes/caminhos_2.glb'],
  after: ['biomes/caminhos.glb']
})

const whole = async (answer: Response) => (answer.ok ? new Response(await answer.arrayBuffer(), { headers: { 'content-type': answer.headers.get('content-type') ?? '' } }) : null)

const grab = (paths: string[], priority: RequestPriority, tell: (share: number) => void = () => {}) => {
  let here = 0
  const one = async (path: string) => {
    const url = assetUrl(path)
    if (asked(url)) return tell(++here / paths.length)
    const job = fetch(url, { priority }).then(whole).catch(() => null)
    shelve(url, job)
    await job
    tell(++here / paths.length)
  }
  return Promise.all(paths.map(one))
}

const foresee = (chunks: string[]) => {
  for (const href of chunks) document.head.append(Object.assign(document.createElement('link'), { rel: 'modulepreload', crossOrigin: '', href }))
}

export async function early(first: BiomeId, tell: (share: number) => void = () => {}, engine: () => Promise<unknown> = () => Promise.resolve(), later: string[] = []) {
  const { land, home, soon, crowd, near, after } = needs(first)
  let motor: Promise<unknown> | null = null
  const start = () => (motor ??= engine().catch(() => null))
  await grab(land, 'high', (share) => {
    tell(share)
    if (share > NEARLY) void start()
  })
  await start()
  await Promise.all([grab(home, 'high'), grab(soon, 'low')])
  await grab(crowd, 'high')
  for (const path of near) await grab([path], 'high')
  await grab(after, 'low')
  foresee(later)
}
