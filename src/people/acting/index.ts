import { GAITS } from './gaits.ts'
import * as hobbies from './hobbies.ts'
import * as idles from './idles.ts'
import * as rest from './rest.ts'
import * as slapstick from './slapstick.ts'
import * as social from './social.ts'
import * as sports from './sports.ts'
import * as toys from './toys.ts'
import type { Act } from './kit.ts'

const { DANCES, ...rally } = social

export const ACTS = { ...idles, ...rest, ...slapstick, ...rally, ...sports, ...hobbies, ...toys } satisfies Record<string, Act>
export type ActId = keyof typeof ACTS
export { DANCES, GAITS }
export { STYLES, type Style, type StyleId } from './gaits.ts'
export { Performer } from './performer.ts'
export type { Act, Foothold, Hand, Stage } from './kit.ts'
