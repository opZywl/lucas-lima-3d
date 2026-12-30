import { RAILS, SKULL } from '../../hunt/peak/plan.ts'
import type { AgeId, Flat, Part, Point, PoseId } from '../types.ts'
import { toward } from './scout.ts'
import type { Stage } from './stage.ts'

const ROOM = 0.32
const NEAR = 1.4
const FENCE = 0.14
const TALL = 1.1

const CAST: readonly { readonly part: Part; readonly at: Flat; readonly to: Flat; readonly pose: PoseId; readonly age: AgeId }[] = [
  { part: 'tale', at: [115.9, -321], to: [114.4, -321.4], pose: 'talk', age: 'elder' },
  { part: 'tale', at: [114.6, -321.8], to: [115.5, -321.1], pose: 'listen', age: 'adult' },
  { part: 'tale', at: [113.3, -321.2], to: [115.5, -321.1], pose: 'listen', age: 'adult' },
  { part: 'friend', at: [113.7, -310.4], to: [115, -311], pose: 'idle', age: 'teen' },
  { part: 'friend', at: [115.5, -309.8], to: [114.9, -311], pose: 'idle', age: 'child' },
  { part: 'child', at: [114.9, -311.1], to: [114.4, -310], pose: 'idle', age: 'child' }
]
const WAY: Flat[] = [[78, -317.4], [86, -317], [95, -314.8], [102, -313.1], [107, -312.2], [111.6, -311.9]]

export const brink = (stage: Stage) => {
  const { scout, biome } = stage
  const { solids } = scout
  const view: Point = [SKULL.x, SKULL.y, SKULL.z]
  solids.add(
    RAILS.filter(({ kind }) => kind !== 'warn').map(({ at: [x, z], yaw, half }) => ({
      shape: 'box' as const,
      surface: 'wood' as const,
      at: [x, solids.ground.height(x, z) + TALL / 2, z],
      quat: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
      half: [half, TALL / 2 + 0.3, FENCE]
    }))
  )
  for (const { part, at, to, pose, age } of CAST) {
    const [x, z] = scout.search(...at, ROOM, NEAR) ?? at
    scout.hold(x, z, ROOM)
    stage.put(x, z, toward(x, z, ...to), pose, { view, part, age, pull: 0.6 })
  }
  for (const [x, z] of WAY) scout.hold(x, z, 0.8)
  stage.cast.walks.push({ path: WAY, loop: false, count: 2, biome, pace: 'stroll', pull: 0.6, part: 'omen' })
}
