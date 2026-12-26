import type { Body } from './body.ts'
import type { Clip } from './clip.ts'
import { crawler } from './crawler.ts'
import { MANNERS } from './manners.ts'
import { quadruped } from './quadruped.ts'

export function* clipsOf(body: Body): Generator<Clip> {
  if (body.rig.has('legAR')) return yield* crawler(body)
  const manner = MANNERS[body.rig.id]
  if (manner) yield* quadruped(body, manner)
}

export const allClips = (body: Body) => new Map([...clipsOf(body)].map((clip) => [clip.name, clip]))
