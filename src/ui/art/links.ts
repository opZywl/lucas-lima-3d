import type { Social } from '../../types'
import { socialIcon } from '../icons'
import { art, at, glyph, lights, tile, type Art } from './draw'

const MIDDLE = { x: 138, y: 150 }
const REACH = 70
const SIZE = 44

export function links(socials: Social[]): Art {
  const count = Math.max(1, socials.length)
  const spots = socials.map((social, index) => {
    const turn = -Math.PI / 2 + (index / count) * Math.PI * 2
    const [x, y] = [MIDDLE.x + Math.cos(turn) * REACH, MIDDLE.y + Math.sin(turn) * REACH * 1.06]
    const bend = turn + 0.5
    const [bx, by] = [MIDDLE.x + Math.cos(bend) * REACH * 0.5, MIDDLE.y + Math.sin(bend) * REACH * 0.5]
    const wire = `M${MIDDLE.x} ${MIDDLE.y}Q${at(bx)} ${at(by)} ${at(x)} ${at(y)}`
    return `<g class="art-link" style="--at:${index}"><path class="art-wire" d="${wire}"/><path class="art-pulse" pathLength="100" d="${wire}"/>${tile(x, y, SIZE, glyph(socialIcon(social), x, y, 22))}</g>`
  })
  const node = art('links', `${spots.join('')}<circle class="art-dot" cx="${MIDDLE.x}" cy="${MIDDLE.y}" r="13"/>`)
  return { node, light: lights(node, node.querySelectorAll('.art-link')) }
}
