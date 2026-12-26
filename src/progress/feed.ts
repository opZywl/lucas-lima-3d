import type { Events } from '../core/events'
import type { BiomeId } from '../types'
import type { Board } from './board.ts'

const PINS = 10
const TARGET_LAP = 100
const CHAIN_GAP = 1.6
const HARD = 0.35
const LETTERS = /letter|letra|name|nome/i
const SNEAKER = /sneaker|tenis|shoe/i
const OWN_CAR = /car|wreck/i

export function feed(events: Events, board: Board, now: () => number = () => performance.now() / 1000) {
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
    events.on('splash', ({ force }) => force > HARD && ledger.reach('splash', 1)),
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
      if (SNEAKER.test(set)) ledger.reach('sneakers', down)
    }),
    events.on('happening', ({ id, state }) => {
      if (state === 'start') ledger.mark('seen', id)
      if (state !== 'won') return
      ledger.mark('won', id)
      ledger.add('wins')
    }),
    events.on('unlock', ({ id }) => {
      if (id === 'sneaker' || id === 'sneakers') ledger.reach('sneakers', id === 'sneaker' ? 1 : 2)
      else board.grant(id)
    })
  ]
  return () => {
    for (const off of offs) off()
  }
}
