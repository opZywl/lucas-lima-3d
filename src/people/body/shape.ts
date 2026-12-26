export type ShapeId = 'regular' | 'tall' | 'round' | 'small' | 'strong' | 'old' | 'teen' | 'child' | 'tot'

export interface Shape {
  tall: number
  torso: number
  hips: [number, number]
  belly: [number, number]
  chest: [number, number]
  head: [number, number, number]
  arm: number
  reach: number
  hand: number
  leg: number
  stride: number
  foot: number
  stoop: number
}

const HEAD = 1.1
const HAND = 1.22
const FOOT = 1.14
const TORSO = 0.94
const LEG = 0.92

const shape = (over: Partial<Shape>): Shape => {
  const it: Shape = { tall: 1, torso: 1, hips: [1, 1], belly: [1, 1], chest: [1, 1], head: [1, 1, 1], arm: 1, reach: 1, hand: 1, leg: 1, stride: 1, foot: 1, stoop: 0, ...over }
  it.head = [it.head[0] * HEAD, it.head[1] * HEAD, it.head[2] * HEAD]
  it.hand *= HAND
  it.foot *= FOOT
  it.torso *= TORSO
  it.stride *= LEG
  return it
}

export const SHAPES: Record<ShapeId, Shape> = {
  regular: shape({}),
  tall: shape({ tall: 1.04, torso: 1.08, stride: 1.2, hips: [0.92, 0.92], belly: [0.86, 0.86], chest: [0.92, 0.9], head: [0.92, 0.97, 0.94], arm: 0.9, reach: 1.16, leg: 0.88, foot: 1.04 }),
  round: shape({ tall: 0.98, hips: [1.3, 1.3], belly: [1.52, 1.62], chest: [1.2, 1.26], head: [1.07, 0.98, 1.02], arm: 1.14, reach: 1, leg: 1.14, stride: 0.88, foot: 1.04 }),
  small: shape({ tall: 0.86, head: [1.1, 1.1, 1.08], hips: [1.06, 1.04], belly: [1.02, 1.02], stride: 0.94 }),
  strong: shape({ tall: 1.04, torso: 1.04, hips: [1, 1], belly: [1.12, 1.1], chest: [1.42, 1.3], head: [0.94, 0.94, 0.94], arm: 1.42, reach: 1.06, hand: 1.22, leg: 1.06, stride: 0.94, foot: 1.08 }),
  old: shape({ tall: 0.9, hips: [1.04, 1.04], belly: [1.12, 1.18], chest: [0.98, 1], head: [1.02, 1.03, 1.02], arm: 0.9, leg: 0.9, stride: 0.92, stoop: 0.3 }),
  teen: shape({ tall: 0.9, hips: [0.88, 0.9], belly: [0.84, 0.86], chest: [0.86, 0.88], head: [1.04, 1.06, 1.04], arm: 0.84, reach: 1.06, leg: 0.84, stride: 1.12, foot: 1.12, hand: 1.04 }),
  child: shape({ tall: 0.7, torso: 0.94, hips: [0.98, 1.02], belly: [1, 1.06], chest: [0.92, 0.96], head: [1.28, 1.26, 1.26], arm: 0.98, reach: 0.92, stride: 0.84, foot: 1.08, hand: 1.02 }),
  tot: shape({ tall: 0.58, torso: 0.9, hips: [1.06, 1.1], belly: [1.12, 1.2], chest: [0.94, 1], head: [1.46, 1.42, 1.44], arm: 1.06, reach: 0.84, stride: 0.7, foot: 1.14, hand: 1.04 })
}

export const blendShape = (a: Shape, b: Shape, t: number): Shape => {
  const mix = (x: any, y: any): any => (typeof x === 'number' ? x + (y - x) * t : x.map((v: number, i: number) => v + (y[i] - v) * t))
  return Object.fromEntries(Object.keys(a).map((key) => [key, mix((a as any)[key], (b as any)[key])])) as unknown as Shape
}
