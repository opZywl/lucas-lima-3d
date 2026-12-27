import { createIsland, layout } from './fisica.island.ts'
import { ride } from './fisica.ride.mjs'
const args = process.argv.slice(2)
const take = (name, fallback) => { const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args[i + 1] }
const roads = take('roads', Object.keys(layout.roads).join()).split(',')
const lanes = take('lanes', '-1,0,1').split(',').map(Number)
const pace = Number(take('speed', 15))
const island = await createIsland({ loose: args.includes('--loose') })
const born = performance.now()
let [metres, count] = [0, 0]
for (const name of roads)
  for (const lane of lanes)
    for (const back of [false, true]) {
      const run = ride(island, layout.roads[name], { lane, back, pace })
      metres += run.metres
      count += run.knocks.length
      for (const { x, y, z, lost, stuck } of run.knocks) console.log(name, lane, back ? 'back' : 'on', `at ${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)}`, stuck ? 'stuck' : `lost ${lost.toFixed(1)} m/s`)
    }
console.log(`${(metres / 1000).toFixed(1)} km driven on ${roads.length} roads in ${((performance.now() - born) / 1000).toFixed(0)} s, ${count} knocks`)
