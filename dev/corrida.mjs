import { readFileSync, writeFileSync } from 'node:fs'
import { Search } from '../src/ui/map/search.ts'
import { Ways } from '../src/ui/map/ways.ts'

const root = new URL('../', import.meta.url)
const read = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'))
const LOOSE = 1.4

export const stops = () => {
  const points = ['lucas', 'natal', 'praia', 'serra', 'caminhos'].flatMap((name) => read(`public/assets/biomes/${name}.json`).points)
  const start = points.find(({ name }) => name === 'start')
  const gates = points.filter(({ name }) => name === 'ring').sort((a, b) => a.index - b.index)
  return [start, ...gates, start].map(({ at }) => [at[0], at[2]])
}

const thin = (points) => {
  if (points.length < 3) return points
  const [ax, az] = points[0]
  const [bx, bz] = points[points.length - 1]
  const long = Math.hypot(bx - ax, bz - az) || 1
  let worst = 0
  let at = 0
  for (let i = 1; i < points.length - 1; i++) {
    const gap = Math.abs((points[i][0] - ax) * (bz - az) - (points[i][1] - az) * (bx - ax)) / long
    if (gap > worst) [worst, at] = [gap, i]
  }
  return worst < LOOSE ? [points[0], points[points.length - 1]] : [...thin(points.slice(0, at + 1)).slice(0, -1), ...thin(points.slice(at))]
}

export const legs = () => {
  const ways = new Ways(readFileSync(new URL('public/assets/terrain/map_ways.bin', root)))
  const search = new Search(ways, Object.values(read('shared/layout.json').roads))
  const all = stops()
  return all.slice(1).map(([bx, bz], i) => {
    const [ax, az] = all[i]
    search.begin(ax, az, bx, bz)
    while (!search.step(5));
    const { points, count } = search.route()
    return thin(Array.from({ length: count }, (_, k) => [points[k * 2], points[k * 2 + 1]])).map((point) => point.map((value) => Math.round(value * 10) / 10))
  })
}

if (process.argv[1]?.endsWith('corrida.mjs')) {
  const found = legs()
  writeFileSync(new URL('shared/course.json', root), `${JSON.stringify({ legs: found })}\n`)
  console.log(found.length, 'trechos,', found.flat().length, 'pontos')
}
