export type AskKind = 'chuff' | 'ripple' | 'poof'

export interface Ask {
  kind: AskKind
  x: number
  y: number
  z: number
  size: number
  vx: number
  vz: number
}

const MOST = 24
const spare: Ask[] = []
const waiting: Ask[] = []

export function ask(kind: AskKind, x: number, y: number, z: number, size: number, vx = 0, vz = 0) {
  if (waiting.length >= MOST) return
  const next = spare.pop() ?? { kind, x: 0, y: 0, z: 0, size: 1, vx: 0, vz: 0 }
  next.kind = kind
  next.x = x
  next.y = y
  next.z = z
  next.size = size
  next.vx = vx
  next.vz = vz
  waiting.push(next)
}

export function answer(act: (wish: Ask) => void) {
  while (waiting.length) {
    const wish = waiting.pop()!
    act(wish)
    spare.push(wish)
  }
}
