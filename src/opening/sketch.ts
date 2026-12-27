import { shotOf } from './pace.ts'
import art from './sketch.json'

const INK = '#a78bfa'
const TIP = '#f5f0ff'
const HEAVY = 1
const FLOOR = 2
const EASE = 2.6
const STEPS = [0.42, 0.7, 0.9, 1]
const PATIENCE = 3200
const HURRY = 2.4
const FADE = 720

interface Stroke {
  heavy: boolean
  from: number
  upTo: number
  spots: number[]
  marks: number[]
}

const lengthsOf = (spots: number[]) => {
  const marks = [0]
  for (let i = 2; i < spots.length; i += 2) marks.push(marks[marks.length - 1] + Math.hypot(spots[i] - spots[i - 2], spots[i + 1] - spots[i - 1]))
  return marks
}

const plan = (): Stroke[] => {
  const [cx, cy] = art.core.map((value) => value / art.unit)
  const lines = (art.strokes as number[][]).map(([kind, ...steps]) => {
    const spots: number[] = []
    let x = 0
    let y = 0
    for (let i = 0; i < steps.length; i += 2) spots.push((x += steps[i]) / art.unit, (y += steps[i + 1]) / art.unit)
    return { kind, spots, marks: lengthsOf(spots), away: Math.hypot(spots[0] - cx, spots[1] - cy) }
  })
  const most = (floor: boolean, of: (line: (typeof lines)[number]) => number) => Math.max(...lines.filter(({ kind }) => (kind === FLOOR) === floor).map(of))
  return lines.map(({ kind, spots, marks, away }) => {
    const floor = kind === FLOOR
    const [start, spread, last] = floor ? [0.74, 0.08, 0.18] : [0, 0.62, 0.2]
    const from = start + (away / most(floor, (line) => line.away)) * spread
    return { heavy: kind === HEAVY, spots, marks, from, upTo: from + last * Math.sqrt(marks[marks.length - 1] / most(floor, (line) => line.marks[line.marks.length - 1])) }
  })
}

export class Sketch {
  readonly element = document.createElement('canvas')
  #pen = this.element.getContext('2d')!
  #strokes = plan()
  #target = 0
  #shown = 0
  #last = performance.now()
  #told = this.#last
  #hurry = false
  #frame = 0
  #calm: boolean
  #whole: () => void = () => {}
  #stop = new AbortController()

  constructor(calm: boolean) {
    this.#calm = calm
    this.element.setAttribute('aria-hidden', 'true')
    this.element.style.pointerEvents = 'none'
    addEventListener('resize', () => this.#fit(), { signal: this.#stop.signal })
    this.#fit()
    this.#frame = requestAnimationFrame(this.#draw)
  }

  progress(share: number) {
    if (share <= this.#target) return
    this.#target = Math.min(1, share)
    this.#told = performance.now()
  }

  finish() {
    this.progress(1)
    this.#hurry = true
    return this.#shown >= 1 ? Promise.resolve() : new Promise<void>((done) => (this.#whole = done))
  }

  async leave() {
    const { element } = this
    await element.animate({ opacity: [1, 0] }, { duration: FADE, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {})
    this.#stop.abort()
    cancelAnimationFrame(this.#frame)
    element.remove()
  }

  #fit() {
    const ratio = Math.min(devicePixelRatio, 2)
    this.element.width = Math.round(innerWidth * ratio)
    this.element.height = Math.round(innerHeight * ratio)
  }

  #trace({ spots, marks, from, upTo }: Stroke, scale: number, heads: number[]) {
    const pen = this.#pen
    const share = (this.#shown - from) / (upTo - from)
    if (share <= 0) return
    const reach = Math.min(1, share) * marks[marks.length - 1]
    pen.moveTo(spots[0] * scale, -spots[1] * scale)
    for (let i = 1; i < marks.length; i++) {
      const x = spots[i * 2]
      const y = spots[i * 2 + 1]
      if (marks[i] <= reach) {
        pen.lineTo(x * scale, -y * scale)
        continue
      }
      const part = (reach - marks[i - 1]) / (marks[i] - marks[i - 1] || 1)
      const hx = spots[i * 2 - 2] + (x - spots[i * 2 - 2]) * part
      const hy = spots[i * 2 - 1] + (y - spots[i * 2 - 1]) * part
      pen.lineTo(hx * scale, -hy * scale)
      heads.push(hx * scale, -hy * scale)
      break
    }
  }

  #draw = (now: number) => {
    this.#frame = requestAnimationFrame(this.#draw)
    const dt = Math.min(0.1, (now - this.#last) / 1000)
    this.#last = now
    const next = STEPS.find((step) => step > this.#target + 0.001) ?? 1
    const goal = this.#target + (next - this.#target) * 0.94 * (1 - Math.exp((this.#told - now) / PATIENCE))
    const before = this.#shown
    this.#shown = this.#calm ? 1 : Math.min(goal, before + (goal - before) * (1 - Math.exp(-dt * EASE)) + (this.#hurry ? dt * HURRY : 0))
    const { width, height } = this.element
    const pen = this.#pen
    const { fov } = shotOf(width / height)
    const scale = height / 2 / Math.tan((fov * Math.PI) / 360)
    const thick = Math.max(1, height / 940)
    pen.setTransform(1, 0, 0, 1, 0, 0)
    pen.clearRect(0, 0, width, height)
    pen.translate(width / 2, height / 2)
    pen.lineCap = pen.lineJoin = 'round'
    pen.strokeStyle = INK
    const heads: number[] = []
    for (const heavy of [false, true]) {
      pen.globalAlpha = heavy ? 1 : 0.72
      pen.lineWidth = thick * (heavy ? 2.1 : 1.3)
      pen.beginPath()
      for (const stroke of this.#strokes) if (stroke.heavy === heavy) this.#trace(stroke, scale, heads)
      pen.stroke()
    }
    pen.fillStyle = TIP
    for (const [alpha, size] of [[0.16, 7], [0.95, 1.9]]) {
      pen.globalAlpha = alpha
      pen.beginPath()
      for (let i = 0; i < heads.length; i += 2) {
        pen.moveTo(heads[i] + size * thick, heads[i + 1])
        pen.arc(heads[i], heads[i + 1], size * thick, 0, Math.PI * 2)
      }
      pen.fill()
    }
    pen.globalAlpha = 1
    if (this.#shown >= 0.999 && this.#hurry) {
      this.#shown = 1
      this.#whole()
    }
  }
}
