import { readFileSync } from 'node:fs'

const file = (path) => readFileSync(new URL(`../public/assets/${path}`, import.meta.url))

export const withRegions = async (world) => {
  const { ctx } = world.engine
  ctx.assets = { json: async (path) => JSON.parse(file(path).toString()), binary: async (path) => new Uint8Array(file(path)).buffer }
  const points = ['mistico', 'vesper', 'arcano'].flatMap((region) => JSON.parse(file(`biomes/${region}.json`).toString()).points.map((point) => ({ ...point, region })))
  world.regions = { points: (name) => points.filter((point) => point.name === name) }
}
