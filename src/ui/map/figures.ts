export type Look = 'dragon' | 'cub' | 'shade' | 'ship' | 'star'

export interface Figure {
  look: Look
  size: number
  rank: number
}

const LINE = '#110f10'
const NIGHT = '#1d1433'
const EYES = '#ffd0ff'
const HULL = '#54406f'

const mirrored = (half: string) => {
  const steps = [...half.matchAll(/([MLQ])([^MLQ]*)/g)].map(([, kind, text]) => ({ kind, at: text.trim().split(/[ ,]+/).map(Number) }))
  let back = ''
  for (let i = steps.length - 1; i > 0; i--) {
    const { kind, at } = steps[i]
    const turn = kind === 'Q' ? `${-at[0]} ${at[1]} ` : ''
    const [x, y] = steps[i - 1].at.slice(-2)
    back += `${kind}${turn}${-x} ${y}`
  }
  return `${half}${back}z`
}

const GROWN = mirrored('M0 0L1.4 1.2L2 3.1L2.9 6L1 5.2L1.3 8.6Q3.6 5.3 7.2 4.6L8 2.6L9.1 4.7Q14.4 5.5 17.6 11.8Q13.6 9.6 12.2 14Q9.2 11 7.3 15.6Q5.2 12.4 2 13.8Q2 17.4 .9 20.8L2.9 22L0 26.4')
const YOUNG = mirrored('M0 0L2 1.3L2.8 3.6L3.6 6.6L1.7 6.1L1.9 8.4Q3.6 6 6 5.6L6.8 3.9L7.8 5.8Q11.6 6.8 13.4 11.8Q10.4 10 9 13.6Q6.6 11.2 4.9 14.6Q3.6 13 2.2 14Q2 16.6 .9 18.6L2.7 19.8L0 23.6')
const FINGERS = { grown: 'M7.6 4.8l4.6 8.4M7 5l.3 9.6M-7.6 4.8l-4.6 8.4M-7 5l-.3 9.6', young: 'M6.6 6l2.3 6.6M-6.6 6l-2.3 6.6' }
const SHIP = { hull: 'M1.8 14.6h20.4L19 21.2H5z', main: 'M12.7 1.9c4.7 1 7.3 4.8 7.7 11h-7.7z', jib: 'M10.7 4.3v8.6H4.2z' }
const STAR = 'M12 1.7l3.2 6.7 7.3 1-5.3 5.1 1.3 7.3L12 18.3l-6.5 3.5 1.3-7.3L1.5 9.4l7.3-1z'

const drawn = (line: string, width: number, ...parts: string[]) => `<g stroke="${line}" stroke-width="${width}" stroke-linejoin="round" paint-order="stroke">${parts.join('')}</g>`
const shape = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`
const fingers = (d: string, line: string, seen: number) => `<path d="${d}" fill="none" stroke="${line}" stroke-opacity="${seen}" stroke-linecap="round"/>`

const looks: Record<Look, { box: string; body: (tone: string) => string }> = {
  dragon: { box: '-21 -8.5 42 42', body: (tone) => drawn(LINE, 3.6, shape(GROWN, tone)) + fingers(FINGERS.grown, LINE, 0.45) },
  cub: { box: '-17 -5.5 34 34', body: (tone) => drawn(LINE, 3.6, shape(YOUNG, tone)) + fingers(FINGERS.young, LINE, 0.45) },
  shade: {
    box: '-21 -8.5 42 42',
    body: (tone) => drawn(LINE, 5.6, shape(GROWN, tone)) + drawn(tone, 2, shape(GROWN, NIGHT)) + fingers(FINGERS.grown, tone, 0.8) + `<path d="M-.95 2.7h.01M.95 2.7h.01" stroke="${EYES}" stroke-width="1.3" stroke-linecap="round"/>`
  },
  ship: { box: '-3 -3 30 30', body: (tone) => drawn(LINE, 3, shape(SHIP.hull, HULL), shape(SHIP.main, tone), shape(SHIP.jib, tone)) },
  star: { box: '-3 -3 30 30', body: (tone) => drawn(LINE, 3, shape(STAR, tone)) }
}

export const LOOKS = Object.keys(looks) as Look[]

export const turning = (look: Look) => look === 'dragon' || look === 'cub' || look === 'shade'

export const figure = (look: Look, tone: string, size: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${looks[look].box}" aria-hidden="true">${looks[look].body(tone)}</svg>`
