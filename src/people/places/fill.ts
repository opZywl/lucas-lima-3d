import type { BiomeData } from '../../biomes/data.ts'
import type { BiomeId } from '../../types.ts'
import { span } from '../mind/dice.ts'
import type { Flat } from '../types.ts'
import { anchorsOf, LOCALS } from './around.ts'
import { toward } from './scout.ts'
import type { Stage } from './stage.ts'

const CELL = 17
const NEAR = 24
const CROWD = 12.5
const ENOUGH = 3
const SEARCH = 7.5

const MOST: Record<BiomeId, number> = { lucas: 34, natal: 14, praia: 14, serra: 22, mistico: 18 }

export const fill = async (stage: Stage, pack: BiomeData, rest: () => Promise<void> | null) => {
  const { scout, cast, biome } = stage
  const anchors = anchorsOf(pack)
  const cells = new Map<string, Flat>()
  for (const [x, z] of anchors) {
    const [i, j] = [Math.round(x / CELL), Math.round(z / CELL)]
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) cells.set(`${a} ${b}`, [a * CELL, b * CELL])
  }
  const paths = pack.walks.flatMap(({ path }) => path)
  const drawn = ([x, z]: Flat) => anchors.reduce((sum, one) => sum + (span(one[0] - x, one[1] - z) < NEAR ? 1 : 0), 0)
  const list = [...cells.values()].map((cell) => ({ cell, pull: drawn(cell) })).sort((a, b) => b.pull - a.pull).map(({ cell }) => cell)
  await rest()
  const troupes = LOCALS[biome]
  let turn = Math.floor(stage.luck() * troupes.length)
  let left = MOST[biome]
  for (const [cx, cz] of list) {
    if (left <= 0) break
    await rest()
    let anchor = anchors[0]
    for (const one of anchors) if (span(one[0] - cx, one[1] - cz) < span(anchor[0] - cx, anchor[1] - cz)) anchor = one
    if (span(anchor[0] - cx, anchor[1] - cz) > NEAR) continue
    let company = 0
    for (const { at } of cast.spots) if (span(at[0] - cx, at[2] - cz) < CROWD) company++
    for (const [x, z] of paths) if (span(x - cx, z - cz) < CROWD) company += 0.2
    if (company >= ENOUGH) continue
    const troupe = troupes[turn % troupes.length]
    const found = scout.search(cx, cz, troupe.room, SEARCH)
    if (!found) continue
    turn++
    left--
    scout.hold(...found, troupe.room)
    const [x, z] = found
    const face = span(anchor[0] - x, anchor[1] - z) > 1.5 ? toward(x, z, ...anchor) : stage.luck() * 6.28
    troupe.play(stage, x, z, face, stage.view(...anchor, 1.6))
  }
}
