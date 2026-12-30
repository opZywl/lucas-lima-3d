import type { StackGroup } from '../../types'
import { art, at, lights, type Art } from './draw'

const HALF = 84
const DEEP = 45
const THICK = 13

const top = (y: number) => `M${138 - HALF + 9} ${y - 5}Q${138 - HALF} ${y} ${138 - HALF + 9} ${y + 5}L${138 - 9} ${y + DEEP - 5}Q138 ${y + DEEP} ${138 + 9} ${y + DEEP - 5}L${138 + HALF - 9} ${y + 5}Q${138 + HALF} ${y} ${138 + HALF - 9} ${y - 5}L${138 + 9} ${y - DEEP + 5}Q138 ${y - DEEP} ${138 - 9} ${y - DEEP + 5}Z`

const side = (y: number) => `M${138 - HALF + 5} ${y}V${y + THICK}Q${138 - HALF + 5} ${y + THICK + 2.5} ${138 - HALF + 9} ${y + THICK + 5}L${138 - 9} ${y + THICK + DEEP - 5}Q138 ${y + THICK + DEEP} ${138 + 9} ${y + THICK + DEEP - 5}L${138 + HALF - 9} ${y + THICK + 5}Q${138 + HALF - 5} ${y + THICK + 2.5} ${138 + HALF - 5} ${y + THICK}V${y}Z`

const studs = (count: number, y: number) => {
  const size = Math.max(3, Math.ceil(Math.sqrt(count)))
  const step = 1 / size
  let marks = ''
  for (let index = 0; index < count; index++) {
    const [u, v] = [(Math.floor(index / size) + 0.5) * step, ((index % size) + 0.5) * step]
    marks += `<ellipse cx="${at(138 + (v - u) * HALF * 0.86)}" cy="${at(y + (u + v - 1) * DEEP * 0.86)}" rx="${at(20 / size)}" ry="${at(10.5 / size)}"/>`
  }
  return `<g class="art-studs">${marks}</g>`
}

export function plates(groups: StackGroup[]): Art {
  const count = Math.max(1, groups.length)
  const step = Math.min(36, 142 / Math.max(1, count - 1))
  const first = 150 - ((count - 1) * step + THICK) / 2
  const drawn = groups.map((group, index) => {
    const y = at(first + (count - 1 - index) * step)
    return { index, markup: `<g class="art-plate" data-at="${index}" style="--at:${index}"><path class="art-side" d="${side(y)}"/><path class="art-top" d="${top(y)}"/>${studs(group.items.length, y)}</g>` }
  })
  const node = art('plates', drawn.map(({ markup }) => markup).join(''))
  const parts = [...node.querySelectorAll('.art-plate')].sort((a, b) => Number(a.getAttribute('data-at')) - Number(b.getAttribute('data-at')))
  return { node, light: lights(node, parts) }
}
