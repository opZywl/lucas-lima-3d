import type { BiomeData } from '../../biomes/data.ts'
import type { BiomeId } from '../../types.ts'
import { span, TAU, wrap } from '../mind/dice.ts'
import type { Flat, Point } from '../types.ts'
import { ahead, toward } from './scout.ts'
import type { Stage } from './stage.ts'
import { catchers, dancers, duo, family, gym, jammers, loner, portrait, readers, resters, singers, trio, type Troupe } from './troupes.ts'

const VIEWS = 8
const WANT = 10
const HALF = 0.6
const TRIES = 4
const CLOSE = 8
const REACH = 40
const SEARCH = 9
const CELL = 14
const NEAR = 26
const APART = 27
const HIGH = 2.8
const ROOM = 2.2

export const DRAWS = new Set(['panel', 'spawn', 'goal', 'fire', 'spin', 'bounce', 'fountain', 'chime', 'foam', 'pins', 'ramp', 'key'])

export const LOCALS: Record<BiomeId, Troupe[]> = {
  lucas: [duo, portrait, jammers, trio, readers, family, duo, dancers, loner('call'), trio],
  natal: [duo, family, singers, trio, portrait, duo, loner('watch'), readers],
  praia: [duo, resters, trio, portrait, catchers, family, gym, resters],
  serra: [duo, readers, trio, portrait, resters, gym, family, loner('photo'), catchers],
  mistico: [readers, duo, trio, singers, portrait, readers, family, loner('photo'), jammers]
}

const HUBS: Record<BiomeId, number> = { lucas: 6, natal: 4, praia: 5, serra: 5, mistico: 5 }

export const anchorsOf = ({ points, spots }: BiomeData): Flat[] => [...points.filter(({ name, kind }) => DRAWS.has(name) || (name === 'sound' && kind !== 'wind' && kind !== 'waterfall')), ...spots].map(({ at }) => [at[0], at[2]])

export const hubsOf = (stage: Stage, { center, points, spots, walks }: BiomeData, anchors: readonly Flat[]) => {
  const { solids } = stage.scout
  const cells = new Map<string, Flat>()
  const crossings = walks.flatMap(({ path }) => path)
  for (const [x, z] of [...anchors, [center[0], center[2]] as Flat, ...crossings]) {
    const [i, j] = [Math.round(x / CELL), Math.round(z / CELL)]
    cells.set(`${i} ${j}`, [i * CELL, j * CELL])
  }
  const roomy = (x: number, z: number) => solids.wet(x, z) < 0 && solids.roomy(x, solids.ground.height(x, z), z, ROOM)
  const pulled = [...cells.values()].map(([x, z]) => {
    let draw = 0
    for (const one of anchors) if (span(one[0] - x, one[1] - z) < NEAR) draw++
    return { x, z, draw }
  })
  const hubs: Flat[] = []
  const spawn = points.find(({ name }) => name === 'spawn')
  const settle = (x: number, z: number, tries: number) => {
    for (let k = 0; k < tries; k++) {
      const px = x + Math.sin(k * 2.4) * k * 0.5
      const pz = z + Math.cos(k * 2.4) * k * 0.5
      if (!roomy(px, pz) || hubs.some((hub) => span(hub[0] - px, hub[1] - pz) < APART)) continue
      return void hubs.push([px, pz])
    }
  }
  if (spawn) hubs.push(ahead(spawn.at[0], spawn.at[2], spawn.yaw, 14))
  settle(center[0], center[2], 44)
  for (const { x, z } of pulled.sort((a, b) => b.draw - a.draw)) {
    if (hubs.length >= HUBS[stage.biome]) break
    settle(x, z, 14)
  }
  return spots.length ? hubs : hubs.slice(0, 1)
}

export const surround = async (stage: Stage, pack: BiomeData, rest: () => Promise<void> | null) => {
  const { scout, cast, biome } = stage
  const troupes = LOCALS[biome]
  let turn = Math.floor(stage.luck() * troupes.length)
  for (const [hx, hz] of hubsOf(stage, pack, anchorsOf(pack))) {
    const eye: Point = [hx, scout.floor(hx, hz) + HIGH, hz]
    const seen: number[] = []
    const look = (x: number, z: number) => {
      const d = span(x - hx, z - hz)
      if (d > 3 && d < REACH && scout.sees(eye, x, z)) seen.push(toward(hx, hz, x, z))
    }
    for (const spot of cast.spots) if (spot.biome === biome) look(spot.at[0], spot.at[2])
    for (const { biome: home, at, players = [] } of cast.games) if (home === biome) for (const [dx, dz] of players) look(at[0] + dx, at[1] + dz)
    await rest()
    for (let v = 0; v < VIEWS; v++) {
      const yaw = (v / VIEWS) * TAU
      for (let tries = 0; tries < TRIES; tries++) {
        let count = 0
        for (const angle of seen) if (Math.abs(wrap(angle - yaw)) < HALF) count++
        if (count >= WANT) break
        const troupe = troupes[turn++ % troupes.length]
        const [gx, gz] = ahead(hx, hz, yaw + (tries & 1 ? -1 : 1) * stage.between(0.05, 0.4), 12 + tries * 5)
        const found = scout.search(gx, gz, troupe.room, SEARCH, (px, pz) => {
          const d = span(px - hx, pz - hz)
          return d > CLOSE && d < REACH && Math.abs(wrap(toward(hx, hz, px, pz) - yaw)) < HALF && scout.sees(eye, px, pz)
        })
        if (!found) continue
        const [x, z] = found
        const spots = cast.spots.length
        const games = cast.games.length
        scout.hold(x, z, troupe.room)
        troupe.play(stage, x, z, toward(x, z, hx, hz) + stage.between(-0.7, 0.7))
        for (const { at } of cast.spots.slice(spots)) look(at[0], at[2])
        for (const { at, players = [] } of cast.games.slice(games)) for (const [dx, dz] of players) look(at[0] + dx, at[1] + dz)
      }
      await rest()
    }
  }
}
