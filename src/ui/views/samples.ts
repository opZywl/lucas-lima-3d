import { assetUrl } from '../../core/url'
import type { Reward } from '../../progress/rewards'
import { drawing, h } from '../dom'
import { icon } from '../icons'

const SPOTS = 'M9 9m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M33 6m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M54 14m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M22 26m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M43 31m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M6 34m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M62 37m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0'
const PATCHES = 'M-2 4c8-8 18-4 17 4s-8 13-13 9-9-8-4-13zM28-3c9-4 20 0 17 8s-12 9-17 5-8-9 0-13zM50 18c8-6 18 0 16 8s-9 10-15 7-8-10-1-15zM20 24c7-5 15 0 13 7s-7 12-13 9-7-12 0-16z'
const SCRAPS: [number, number, number, string][] = [
  [6, 6, 20, '#ff8fc8'],
  [22, 14, -30, '#ffe45c'],
  [38, 5, 45, '#6ee7a8'],
  [54, 12, 10, '#7fd0ff'],
  [12, 26, -12, '#7fd0ff'],
  [30, 29, 28, '#ff8fc8'],
  [47, 27, -40, '#ffe45c'],
  [60, 31, 15, '#6ee7a8']
]

const art: Record<NonNullable<Reward['pattern']>, (second: string) => string> = {
  plain: () => '',
  two: (second) => `<path fill="${second}" d="M0 22h66v18H0z"/>`,
  stripes: (second) => `<path fill="${second}" d="M23 0h6v40h-6zM37 0h6v40h-6z"/>`,
  spots: (second) => `<path fill="${second}" d="${SPOTS}"/>`,
  cow: (second) => `<path fill="${second}" d="${PATCHES}"/>`,
  checks: (second) => Array.from({ length: 11 }, (_, i) => `<path fill="${second}" d="M${i * 6} ${i % 2 ? 14 : 20}h6v6h-6z"/>`).join(''),
  paper: () => SCRAPS.map(([x, y, turn, tone]) => `<path fill="${tone}" transform="rotate(${turn} ${x} ${y})" d="M${x - 4} ${y - 4}h8v8h-8z"/>`).join('')
}

export function drawPaint(reward: Reward, open: boolean) {
  const [first, second] = reward.colors!
  const node = h('span', { class: `sample${open ? '' : ' is-shadow'}`, 'aria-hidden': 'true' })
  node.innerHTML = `<svg viewBox="0 0 66 40" preserveAspectRatio="xMidYMid slice"><path fill="${first}" d="M0 0h66v40H0z"/>${art[reward.pattern ?? 'plain'](second)}</svg>`
  return node
}

export function drawHat(reward: Reward, open: boolean) {
  const node = h('span', { class: `sample is-hat${open ? '' : ' is-shadow'}`, 'aria-hidden': 'true' })
  node.append(reward.need ? h('img', { src: assetUrl(`progress/${reward.id}.webp`), alt: '', width: 96, height: 72, loading: 'lazy', decoding: 'async' }) : drawing(icon('car', { size: 34, stroke: 1.4 }), 'sample-bare'))
  return node
}
