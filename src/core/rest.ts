export type Rest = () => Promise<void> | null

const BUDGET = { loading: 24, hold: 17, rush: 6, title: 7, driving: 3 }
const STUCK = 250
const SHARE = 2.4
const HASTE = 0.3
const LONGEST = 120
const world = globalThis as any

export type Tempo = keyof typeof BUDGET

let tempo: Tempo = 'loading'
let opened = 0
let hushed = 0
let drawn = 0
let turn: Promise<void> | null = null

const breathe = () =>
  new Promise<void>((done) => {
    if (tempo !== 'loading' && world.requestAnimationFrame && !world.document?.hidden) {
      world.requestAnimationFrame(() => setTimeout(done, 0))
      setTimeout(done, STUCK)
    } else if (world.scheduler?.yield) void world.scheduler.yield().then(done)
    else setTimeout(done, 0)
  })

const next = () =>
  (turn ??= breathe().then(() => {
    turn = null
    opened = performance.now()
  }))

const silent = () => (tempo === 'title' || tempo === 'driving') && performance.now() < hushed

const allowed = () => {
  if (tempo === 'hold') return Math.min(LONGEST, Math.max(BUDGET.hold, drawn * SHARE))
  return tempo === 'rush' ? Math.max(BUDGET.rush, drawn * HASTE) : BUDGET[tempo]
}

const spent = () => silent() || performance.now() - opened >= allowed()

async function wait() {
  do await next()
  while (spent())
}

export const rest: Rest = () => (spent() ? wait() : null)

export function workDuring(value: Tempo) {
  tempo = value
}

export function drew(ms: number) {
  drawn += (ms - drawn) * 0.3
}

export function lend(ms: number, during: Tempo = 'driving') {
  BUDGET[during] = ms
}

export function hush(seconds: number) {
  hushed = performance.now() + seconds * 1000
}
