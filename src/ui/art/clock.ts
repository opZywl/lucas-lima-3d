import { art, at, type Art } from './draw'

const X = 138
const Y = 150
const ZONE = 'America/Sao_Paulo'

const tick = (index: number) => {
  const turn = (index / 12) * Math.PI * 2
  const [sin, cos] = [Math.sin(turn), -Math.cos(turn)]
  const inner = index % 3 ? 73 : 67
  return `M${at(X + sin * inner)} ${at(Y + cos * inner)}L${at(X + sin * 78)} ${at(Y + cos * 78)}`
}

const spots = [
  [X, Y + 46],
  [X + 40, Y + 5],
  [X, Y - 37],
  [X - 40, Y + 5]
]

const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180)

const clear = (...hands: number[]) => {
  const free = spots.map((_, index) => Math.min(...hands.map((angle) => apart(angle, 180 - index * 90))))
  return spots[free.indexOf(Math.max(...free))]
}

const onward = () => {
  let [last, laps] = [0, 0]
  return (degrees: number) => {
    if (degrees < last - 180) laps += 360
    last = degrees
    return degrees + laps
  }
}

const hand = (name: string, length: number) => `<path class="art-hand is-${name}" d="M${X} ${Y}V${Y - length}"/>`

export function clock(): Art {
  const node = art(
    'clock',
    `<circle class="art-face" cx="${X}" cy="${Y}" r="88"/><circle class="art-rim" cx="${X}" cy="${Y}" r="84"/><path class="art-ticks" d="${Array.from({ length: 12 }, (_, index) => tick(index)).join('')}"/><text class="art-time"></text>${hand('hour', 40)}${hand('minute', 62)}<g class="art-hand is-second"><circle class="art-dot" cx="${X}" cy="${Y - 84}" r="6"/></g><circle class="art-dot" cx="${X}" cy="${Y}" r="9"/>`
  )
  const [hour, minute, second] = ['hour', 'minute', 'second'].map((name) => node.querySelector<SVGElement>(`.is-${name}`)!)
  const digits = node.querySelector('.art-time')!
  const read = new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
  const turn = (element: SVGElement, degrees: number) => (element.style.transform = `rotate(${degrees.toFixed(2)}deg)`)
  const [hourly, minutely, secondly] = [onward(), onward(), onward()]
  const write = () => {
    const [h, m, s] = read.format(new Date()).split(':').map(Number)
    const long = m * 6 + s / 10
    const short = (h % 12) * 30 + m / 2
    const [x, y] = clear(short, long)
    turn(hour, hourly(short))
    turn(minute, minutely(long))
    turn(second, secondly(s * 6))
    digits.setAttribute('x', String(x))
    digits.setAttribute('y', String(y))
    digits.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  }
  write()
  const timer = setInterval(write, 1000)
  return { node, dispose: () => clearInterval(timer) }
}
