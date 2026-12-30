import type { Certificate } from '../../types'
import { WIDE, art, at, lights, tile, type Art } from './draw'
import { issuer } from './issuers'

const SIZE = 47
const PITCH = 55
const DROP = 51
const MIDDLE = WIDE / 2
const FIRST = 27

type Spot = { x: number; y: number; ring: number }

const rows = [3, 4, 5, 4, 3]

function spots(count: number): Spot[] {
  const seal: Spot[] = []
  rows.forEach((width, row) => {
    for (let i = 0; i < width; i++) {
      const [x, y] = [(i - (width - 1) / 2) * PITCH, (row - 2) * DROP]
      seal.push({ x, y, ring: Math.round(Math.hypot(x, y) / PITCH) })
    }
  })
  const sorted = seal.filter(({ ring }) => ring > 0).sort((a, b) => a.ring - b.ring || Math.atan2(a.x, -a.y) - Math.atan2(b.x, -b.y))
  const tails: Spot[] = []
  for (let row = 0; sorted.length + tails.length < count; row++) {
    const lanes = row % 2 ? [-2, -1, 1, 2] : row ? [-1.5, 1.5] : [-1.5, -0.5, 0.5, 1.5]
    for (const lane of lanes) tails.push({ x: lane * PITCH, y: (3 + row) * DROP, ring: 3 + row })
  }
  return [...sorted, ...tails].slice(0, count)
}

function scatter(certificates: Certificate[], places: Spot[]) {
  const left = certificates.map((certificate, index) => ({ index, name: certificate.institution }))
  const placed: { index: number; name: string; spot: Spot }[] = []
  for (const spot of places) {
    const near = new Set(placed.filter((other) => Math.hypot(other.spot.x - spot.x, other.spot.y - spot.y) < PITCH * 1.2).map(({ name }) => name))
    const amount = (name: string) => left.reduce((sum, other) => sum + (other.name === name ? 1 : 0), 0)
    const free = left.filter(({ name }) => !near.has(name))
    const choice = (free.length ? free : left).reduce((best, item) => (amount(item.name) > amount(best.name) ? item : best))
    left.splice(left.indexOf(choice), 1)
    placed.push({ ...choice, spot })
  }
  return placed
}

export function medal(certificates: Certificate[]): Art {
  const placed = scatter(certificates, spots(certificates.length))
  const deepest = Math.max(2 * DROP, ...placed.map(({ spot }) => spot.y))
  const middle = FIRST + 2 * DROP
  const piece = ({ name, spot }: (typeof placed)[number]) => {
    const [x, y] = [MIDDLE + spot.x, middle + spot.y]
    const side = SIZE * 0.54
    return tile(x, y, SIZE, `<svg x="${at(x - side / 2)}" y="${at(y - side / 2)}" width="${at(side)}" height="${at(side)}" viewBox="0 0 24 24">${issuer(name)}</svg>`, 'art-piece', `--ring:${spot.ring}`)
  }
  const seal = tile(MIDDLE, middle, SIZE, `<svg x="${MIDDLE - 15}" y="${middle - 15}" width="30" height="30" viewBox="0 0 24 24"><path stroke-width="2.4" d="M8.6 4.6H7.9a2.5 2.5 0 0 0-2.5 2.5v2.4A2.5 2.5 0 0 1 2.9 12a2.5 2.5 0 0 1 2.5 2.5v2.4a2.5 2.5 0 0 0 2.5 2.5h.7M15.4 4.6h.7a2.5 2.5 0 0 1 2.5 2.5v2.4a2.5 2.5 0 0 0 2.5 2.5 2.5 2.5 0 0 0-2.5 2.5v2.4a2.5 2.5 0 0 1-2.5 2.5h-.7"/><circle class="art-solid" cx="12" cy="12" r="1.9"/></svg>`, 'art-seal', '--ring:0')
  const node = art('medal', placed.map(piece).join('') + seal, Math.ceil(middle + deepest + FIRST), false)
  const pieces = node.querySelectorAll('.art-piece')
  const parts: Element[] = []
  placed.forEach(({ index }, order) => (parts[index] = pieces[order]))
  return { node, light: lights(node, parts) }
}
