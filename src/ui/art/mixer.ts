import { art, type Art } from './draw'

const LANES = [84, 138, 192]
const TOP = 78
const LONG = 144

export interface Mixer extends Art {
  set(lane: number, value: number): void
}

export function mixer(values: number[]): Mixer {
  const node = art(
    'mixer',
    LANES.map((x, lane) => `<g class="art-lane" style="--at:${lane}"><path class="art-slot" d="M${x} ${TOP}v${LONG}"/><path class="art-level" pathLength="1" d="M${x} ${TOP + LONG}v-${LONG}"/><g class="art-knob"><rect x="${x - 19}" y="${TOP + LONG - 12}" width="38" height="24" rx="8"/><path d="M${x - 8} ${TOP + LONG}h16"/></g></g>`).join('')
  )
  const lanes = [...node.querySelectorAll<SVGGElement>('.art-lane')]
  const set = (lane: number, value: number) => {
    lanes[lane]?.style.setProperty('--value', String(value))
    lanes[lane]?.style.setProperty('--lift', `${-value * LONG}px`)
  }
  values.forEach((value, lane) => set(lane, value))
  return { node, set }
}
