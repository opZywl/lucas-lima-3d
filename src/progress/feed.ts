import type { Events } from '../core/events'
import type { BiomeId, Vec3Like } from '../types'
import type { Board } from './board.ts'
import { goals } from './catalogue.ts'

const PINS = 10
const TARGET_LAP = 100
const CHAIN_GAP = 1.6
const LETTERS = /letter|letra|name|nome/i
const SNEAKER = /sneaker|tenis|shoe/i
const OWN_CAR = /car|wreck/i
const WANTED = new Set(goals.map(({ stat }) => stat))
const GIANTS = new Set(['marulho', 'fossa'])

export function feed(events: Events, board: Board, now: () => number = () => performance.now() / 1000, near: (position: Vec3Like) => boolean = () => true, sees: (position: Vec3Like) => boolean = () => false) {
  const { ledger } = board
  let biome: BiomeId = 'lucas'
  let chain = 0
  let last = -Infinity
  const offs = [
    events.on('biome', ({ id }) => {
      biome = id
      ledger.mark('tour', id)
    }),
    events.on('panel', ({ request }) => {
      if (!request) return
      if (request.kind === 'jobs' && request.index !== undefined) ledger.mark('trail', String(request.index))
      if (request.kind === 'downloads' && request.id) ledger.reach('gift', 1)
      if (request.kind === 'certificates') ledger.reach('papers', 1)
      if (request.kind === 'social' || request.kind === 'socials') ledger.reach('socials', 1)
      if (request.kind === 'stack') ledger.reach('tools', 1)
      if (request.kind === 'about' || request.kind === 'now') ledger.mark('about', request.kind)
    }),
    events.on('wonder', ({ id, part }) => (part ? ledger.mark(id, part) : ledger.reach(id, 1))),
    events.on('collect', ({ found, total }) => {
      board.setTotal('gems', total)
      ledger.reach('gems', found)
    }),
    events.on('lap', ({ seconds }) => {
      ledger.add('laps')
      if (seconds <= TARGET_LAP) ledger.reach('fastlap', 1)
    }),
    events.on('goal', () => {
      ledger.add('goal')
      if (biome === 'natal') ledger.add('coldshot')
    }),
    events.on('jump', ({ meters }) => ledger.reach('leap', Math.floor(meters))),
    events.on('strike', ({ pins }) => pins >= PINS && ledger.add('strike')),
    events.on('horn', () => ledger.add('horn')),
    events.on('hop', () => ledger.add('hop')),
    events.on('lowrider', () => ledger.add('lowrider')),
    events.on('flip', ({ kind, turns }) => {
      ledger.add(kind, 1)
      ledger.reach('turns', turns)
    }),
    events.on('turtle', ({ seconds }) => {
      ledger.reach('turtle', 1)
      ledger.reach('turtlelong', Math.floor(seconds))
    }),
    events.on('crash', () => ledger.add('crash')),
    events.on('wreck', () => ledger.add('wreck')),
    events.on('boom', ({ source, car }) => {
      if (car && !OWN_CAR.test(source)) ledger.add('blown')
      if (OWN_CAR.test(source)) return
      const time = now()
      chain = time - last < CHAIN_GAP ? chain + 1 : 1
      last = time
      ledger.add('bomb')
      ledger.reach('chain', chain)
    }),
    events.on('topple', ({ set, down, total }) => {
      if (LETTERS.test(set)) {
        board.setTotal('letters', total)
        ledger.reach('letters', down)
      }
      if (SNEAKER.test(set)) ledger.mark('sneakers', set)
    }),
    events.on('happening', ({ id, state }) => {
      if (state === 'start') ledger.mark('seen', id)
      if (state !== 'won') return
      ledger.mark('won', id)
      ledger.add('wins')
    }),
    events.on('dragon', ({ kin, act, position }) => {
      const stat = `${kin}:${act}`
      const wanted = WANTED.has(stat)
      if (!near(position) && !((wanted || GIANTS.has(kin)) && sees(position))) return
      ledger.mark('kin', kin)
      if (wanted) ledger.add(stat)
    }),
    events.on('rescue', ({ id, total, position }) => {
      board.setTotal('freedAll', total)
      if (near(position)) ledger.mark('freed', id)
    }),
    events.on('sunk', ({ by }) => by !== 'fire' && ledger.add('sunk')),
    events.on('netted', () => ledger.add('netted')),
    events.on('unlock', ({ id }) => {
      if (id === 'sneaker' || id === 'sneakers') ledger.reach('sneakers', id === 'sneaker' ? 1 : 2)
      else board.grant(id)
    })
  ]
  return () => {
    for (const off of offs) off()
  }
}
