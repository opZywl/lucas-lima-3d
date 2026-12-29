import type { BiomeId } from '../types.ts'
import { asked, shelve } from './net.ts'
import { assetUrl } from './url.ts'

const LAND = ['terrain/relief.bin', 'terrain/floors.bin', 'terrain/soil_a.webp', 'terrain/soil_b.webp', 'terrain/soil_c.webp', 'terrain/sunlight.webp', 'tex/patches.webp', 'tex/strokes.webp', 'biomes/index.json', 'terrain/climate.webp', 'sky/puffs_a.webp', 'sky/puffs_b.webp', 'sky/puffs_shape.webp', 'tex/water.webp', 'terrain/shore.webp', 'car/toy.glb', 'car/boat.bin']
const LIFE = ['terrain/plants.json', 'terrain/plants.bin', 'vegetation/plants.glb', 'vegetation/shapes.webp', 'blast/letters.glb', 'blast/bombs.glb', 'blast/car.glb', 'blast/yeezy.glb']
const REGIONS = ['lucas', 'natal', 'praia', 'serra', 'caminhos', 'costa']
const LIT = ['lucas', 'natal']

export const needs = (first: BiomeId) => ({
  land: [...LAND, ...REGIONS.map((id) => `biomes/${id}.json`)],
  home: [`biomes/${first}.glb`, ...(LIT.includes(first) ? [`biomes/light_${first}.webp`] : [])],
  soon: LIFE,
  after: ['people/folk.json', 'people/folk.bin', 'fx/emblem.webp', 'biomes/caminhos.glb']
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

export async function early(first: BiomeId, tell?: (share: number) => void, engine: Promise<unknown> = Promise.resolve()) {
  const { land, home, soon, after } = needs(first)
  await Promise.all([grab(land, 'high', tell), engine.catch(() => null)])
  await Promise.all([grab(home, 'high'), grab(soon, 'low')])
  await grab(after, 'low')
}
