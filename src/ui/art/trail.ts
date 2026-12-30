import type { Job } from '../../types'
import { art, at, lights, type Art } from './draw'

const bends = [
  [82, 223],
  [192, 206],
  [98, 187],
  [173, 169],
  [136, 151],
  [158, 128],
  [150, 98]
]
const TURN = 0.75
const STEPS = 20

const legs = bends.slice(1).map(([x, y], index) => {
  const [px, py] = bends[index]
  const lift = (py - y) * TURN
  return { px, py, x, y, lift }
})

const curve = legs.reduce((d, { px, py, x, y, lift }) => `${d}C${px} ${at(py - lift)} ${x} ${at(y + lift)} ${x} ${y}`, `M${bends[0].join(' ')}`)

const steps = legs.flatMap(({ px, py, x, y, lift }) =>
  Array.from({ length: STEPS }, (_, index) => {
    const t = (index + 1) / STEPS
    const ease = t * t * (3 - 2 * t)
    const u = 1 - t
    return [px + (x - px) * ease, u ** 3 * py + 3 * u * u * t * (py - lift) + 3 * u * t * t * (y + lift) + t ** 3 * y]
  })
)
steps.unshift(bends[0])

const reach = steps.reduce<number[]>((all, [x, y], index) => [...all, index ? all[index - 1] + Math.hypot(x - steps[index - 1][0], y - steps[index - 1][1]) : 0], [])

const spot = (share: number) => {
  const far = share * reach.at(-1)!
  return steps[reach.findIndex((length) => length >= far - 1e-6)]
}

export function trail(jobs: Job[]): Art {
  const last = jobs.length - 1
  const stops = jobs.map((_, index) => {
    const [x, y] = spot(last > 0 ? 0.03 + (index / last) * 0.97 : 1).map(at)
    return `<g class="art-stop"><circle class="art-halo" cx="${x}" cy="${y}" r="13"/><circle class="art-dot" cx="${x}" cy="${y}" r="7"/></g>`
  })
  const node = art(
    'trail',
    `<path class="art-hill" d="M60 232 110 140l14 18 26-60 66 134z"/><path class="art-snow" d="M139 123.5 150 98l12.5 25.5-7-4-5.5 6.5-5-6z"/><path class="art-way" d="${curve}"/><path class="art-pole" d="M150 96V60"/><path class="art-flag" d="M151 60h29l-8 8.5 8 8.5h-29z"/><g class="art-stops">${stops.join('')}</g>`
  )
  return { node, light: lights(node, node.querySelector('.art-stops')!.children) }
}
