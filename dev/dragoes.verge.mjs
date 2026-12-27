import { layout, openWorld } from './dragoes.world.mjs'
import { BINS, Lanes } from '../src/wings/beasts/lanes.ts'
const { field } = await openWorld()
const lanes = new Lanes(layout.roads, field.rest)
let from = 0
for (const name of Object.keys(layout.roads)) {
  const to = lanes.last[from]
  const out = []
  for (const [lat, half] of [[4.7, 2.2], [4.1, 1.7], [3.7, 1.4], [0, 2.8], [0, 1.9]]) {
    const row = []
    for (const k of lat ? [-1, 1] : [1]) {
      let free = 0
      let shut = 0
      for (let at = from; at <= to; at++) {
        const need = lanes.need(at, lat * k, half)
        if (need === Infinity) shut++
        else if (need < 4.2) free++
      }
      row.push(`${Math.round((free / (to - from + 1)) * 100)}(${Math.round((shut / (to - from + 1)) * 100)})`)
    }
    out.push(`${lat}/${half} ${row.join(' ')}`)
  }
  console.log(name.padEnd(11), out.join(' | '))
  from = to + 1
}
const shut = []
for (let at = 0; at < 49; at += 3) shut.push([...lanes.low.subarray(at * BINS, at * BINS + BINS)].map((v, i) => `${v}${lanes.high[at * BINS + i] < 255 ? `^${lanes.high[at * BINS + i]}` : ''}`).join(' '))
console.log(shut.join('\n'))
process.exit(0)
