import type { BiomeId } from '../types.ts'
import { shelve } from './net.ts'
import { assetUrl } from './url.ts'

const LAND = ['terrain/relief.bin', 'terrain/floors.bin', 'terrain/soil_a.webp', 'terrain/soil_b.webp', 'terrain/soil_c.webp', 'terrain/sunlight.webp', 'tex/patches.webp', 'tex/strokes.webp', 'biomes/index.json', 'terrain/climate.webp', 'sky/puffs_a.webp', 'sky/puffs_b.webp', 'sky/puffs_shape.webp', 'tex/water.webp', 'terrain/shore.webp', 'car/toy.glb']
const LIFE = ['car/boat.bin', 'terrain/plants.json', 'terrain/plants.bin', 'vegetation/plants.glb', 'vegetation/shapes.webp', 'blast/letters.glb', 'blast/bombs.glb', 'blast/car.glb', 'blast/yeezy.glb']
const REGIONS = ['lucas', 'natal', 'praia', 'serra', 'caminhos', 'costa']
const LIT = ['lucas', 'natal']

export const needs = (first: BiomeId) => ({
  land: LAND,
  home: [`biomes/${first}.json`, `biomes/${first}.glb`],
  soon: [...REGIONS.filter((id) => id !== first).map((id) => `biomes/${id}.json`), ...LIFE, ...(LIT.includes(first) ? [`biomes/light_${first}.webp`] : [])],
  after: ['people/folk.json', 'people/folk.bin', 'fx/emblem.webp', 'biomes/caminhos.glb']
})

const whole = async (answer: Response) => (answer.ok ? new Response(await answer.arrayBuffer(), { headers: { 'content-type': answer.headers.get('content-type') ?? '' } }) : null)

const grab = (paths: string[], priority: RequestPriority, tell: (share: number) => void = () => {}) => {
  let here = 0
  const one = async (path: string) => {
    const url = assetUrl(path)
    const job = fetch(url, { priority }).then(whole).catch(() => null)
    shelve(url, job)
    await job
    tell(++here / paths.length)
  }
  return Promise.all(paths.map(one))
}

export async function early(first: BiomeId, tell?: (share: number) => void) {
  const { land, home, soon, after } = needs(first)
  const near = grab(land, 'high', tell)
  const plaza = grab(home, 'high')
  await near
  await Promise.all([plaza, grab(soon, 'low')])
  await grab(after, 'low')
}
