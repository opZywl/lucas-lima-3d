import type { BiomeId } from '../types'
import { assetUrl } from './url'

const LAND = ['terrain/height.bin', 'terrain/layers_a.webp', 'terrain/layers_b.webp', 'terrain/layers_c.webp', 'terrain/light_a.webp', 'terrain/light_b.webp', 'tex/noise.webp', 'tex/strokes.webp', 'basis/basis_transcoder.js', 'basis/basis_transcoder.wasm', 'biomes/index.json', 'terrain/climate.webp', 'sky/clouds_a.webp', 'sky/clouds_b.webp', 'tex/water_n.ktx2', 'tex/foam.ktx2', 'terrain/shore.webp', 'car/toy.glb']
const NATURE = ['fx/bits.webp', 'fx/leaves.webp', 'fx/emblem.webp', 'fx/fire.webp', 'fx/puff_a.webp', 'fx/puff_b.webp', 'terrain/plants.json', 'terrain/plants.bin', 'vegetation/plants.glb', 'vegetation/bark_color.ktx2', 'vegetation/broadleaf_color.ktx2', 'vegetation/conifer_color.ktx2', 'vegetation/tropical_color.ktx2', 'vegetation/far_color.ktx2', 'vegetation/far_normal.ktx2']

const grab = (path: string, priority: RequestPriority) => fetch(assetUrl(path), { priority }).then((answer) => (answer.ok ? answer.arrayBuffer() : null), () => null)

const region = (id: string, priority: RequestPriority) => Promise.all([grab(`biomes/${id}.glb`, priority), grab(`biomes/${id}.json`, priority)])

export async function early(first: BiomeId) {
  await Promise.all([...LAND.map((path) => grab(path, 'high')), region(first, 'high')])
  await Promise.all(NATURE.map((path) => grab(path, 'low')))
  await region('caminhos', 'low')
}
