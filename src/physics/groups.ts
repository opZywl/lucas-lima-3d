export const TERRAIN = 0x0001
export const STATIC = 0x0002
export const LIGHT = 0x0004
export const HEAVY = 0x0008
export const CAR = 0x0010
export const WHEEL = 0x0020
export const SKIRT = 0x0040
export const WALKER = 0x0080
export const PROBE = 0x0100
export const SLENDER = 0x0200
export const BELLY = 0x0400
export const FIXED = STATIC | SLENDER

const groups = (member: number, meets: number) => ((member << 16) | meets) >>> 0

export const GROUPS = {
  terrain: groups(TERRAIN, LIGHT | HEAVY | BELLY | PROBE),
  static: groups(STATIC, LIGHT | HEAVY | CAR | WHEEL | PROBE),
  slender: groups(SLENDER, LIGHT | HEAVY | CAR | WHEEL | PROBE),
  light: groups(LIGHT, TERRAIN | STATIC | SLENDER | LIGHT | HEAVY | CAR | WHEEL | SKIRT | WALKER | PROBE),
  heavy: groups(HEAVY, TERRAIN | STATIC | SLENDER | LIGHT | HEAVY | CAR | WHEEL | PROBE),
  squat: groups(LIGHT, TERRAIN | STATIC | SLENDER | LIGHT | HEAVY | CAR | WHEEL | SKIRT | PROBE),
  car: groups(CAR, STATIC | SLENDER | LIGHT | HEAVY | PROBE),
  belly: groups(BELLY, TERRAIN),
  wheel: groups(WHEEL, STATIC | SLENDER | LIGHT | HEAVY),
  skirt: groups(SKIRT, LIGHT),
  walker: groups(WALKER, LIGHT | PROBE),
  frame: groups(CAR, FIXED)
}

export const RAYS = {
  terrain: groups(PROBE, TERRAIN),
  fixed: groups(PROBE, FIXED),
  camera: groups(PROBE, TERRAIN | STATIC | HEAVY),
  solid: groups(PROBE, TERRAIN | STATIC | SLENDER),
  wheel: groups(PROBE, TERRAIN | STATIC | SLENDER | HEAVY),
  dynamic: groups(PROBE, LIGHT | HEAVY),
  any: groups(PROBE, TERRAIN | STATIC | SLENDER | LIGHT | HEAVY | CAR | WALKER)
}

export type RayFilter = keyof typeof RAYS
