import type { BiomeId } from '../types'
import { assetUrl } from './url'

const LAND = ['terrain/height.bin', 'terrain/floors.bin', 'terrain/soil_a.webp', 'terrain/soil_b.webp', 'terrain/soil_c.webp', 'terrain/sunlight.webp', 'tex/patches.webp', 'tex/strokes.webp', 'biomes/index.json', 'terrain/climate.webp', 'sky/puffs_a.webp', 'sky/puffs_b.webp', 'sky/puffs_shape.webp', 'tex/water.webp', 'terrain/shore.webp', 'car/toy.glb']
const NATURE = ['fx/emblem.webp', 'terrain/plants.json', 'terrain/plants.bin', 'vegetation/plants.glb', 'vegetation/shapes.webp']

const grab = (path: string, priority: RequestPriority) => fetch(assetUrl(path), { priority }).then((answer) => (answer.ok ? answer.arrayBuffer() : null), () => null)

const region = (id: string, priority: RequestPriority) => Promise.all([grab(`biomes/${id}.glb`, priority), grab(`biomes/${id}.json`, priority)])

export async function early(first: BiomeId) {
  await Promise.all([...LAND.map((path) => grab(path, 'high')), region(first, 'high')])
  await Promise.all(NATURE.map((path) => grab(path, 'low')))
  await region('caminhos', 'low')
}
