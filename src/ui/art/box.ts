import type { Download } from '../../types'
import { art, at, lights, type Art } from './draw'

const sheet = (x: number, y: number, turn: number, index: number) =>
  `<g class="art-sheet" style="--at:${index}"><g transform="translate(${at(x)} ${at(y)}) rotate(${at(turn)})"><path class="art-paper" d="M-15 24V-19a5 5 0 0 1 5-5H5l10 10v38z"/><path class="art-fold" d="M5-24v10h10"/><path class="art-fold" d="M-7-4H6M-7 5H6"/></g></g>`

export function box(downloads: Download[]): Art {
  const count = Math.max(1, downloads.length)
  const files = downloads.map((_, index) => {
    const spread = count > 1 ? index / (count - 1) - 0.5 : 0
    return sheet(138 + spread * 118, 128 + Math.abs(spread) * 34 - (index % 2) * 13, spread * 44, index)
  })
  const node = art(
    'box',
    `<path class="art-inside" d="M56 162l82-30 82 30-82 30z"/>${files.join('')}<path class="art-front" d="M56 162v56l82 32v-58z"/><path class="art-front" d="M220 162v56l-82 32v-58z"/><path class="art-flap" d="M56 162 40 186l82 32 16-26zM220 162l16 24-82 32-16-26z"/><path class="art-tape" d="M138 198v20"/>`
  )
  return { node, light: lights(node, node.querySelectorAll('.art-sheet')) }
}
