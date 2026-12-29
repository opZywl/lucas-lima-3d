export type Shape = 'slab' | 'shelf' | 'stump' | 'block' | 'tower' | 'den'

export interface Stone {
  readonly shape: Shape
  readonly x: number
  readonly z: number
  readonly yaw: number
  readonly size: number
}

export const SHAPES: Record<Shape, { readonly radius: number; readonly tall: number }> = {
  slab: { radius: 1.15, tall: 0.95 },
  shelf: { radius: 1.4, tall: 0.95 },
  stump: { radius: 1.2, tall: 1.2 },
  block: { radius: 1.5, tall: 2.1 },
  tower: { radius: 1.15, tall: 3.3 },
  den: { radius: 2.2, tall: 3.5 }
}

const stone = (shape: Shape, x: number, z: number, yaw: number, size = 1): Stone => ({ shape, x, z, yaw, size })

export const STONES: readonly Stone[] = [
  stone('shelf', 167.4, -313.1, 2.59),
  stone('slab', 169.2, -309.1, 2.54, 0.8),
  stone('slab', 164.2, -309.9, 2.71, 1.25),
  stone('slab', 174.2, -309.1, 2.62, 0.9),
  stone('shelf', 175.7, -305.9, 2.64, 1.05),
  stone('slab', 171.2, -305.4, 2.67, 0.85),
  stone('slab', 175.5, -302.6, 2.71, 1.35),
  stone('slab', 182.7, -304.3, 2.77, 0.85),
  stone('shelf', 185, -301.4, 2.76, 0.95),
  stone('slab', 180.4, -301.1, 2.78, 1.1),
  stone('slab', 191.2, -300.4, 2.45),
  stone('slab', 193.2, -296.2, 2.5, 1.3),
  stone('slab', 188.6, -297.4, 2.54, 0.8),
  stone('stump', 178.8, -323.6, 0.4),
  stone('block', 182, -326, 1.9),
  stone('tower', 186.4, -324.4, 0.7),
  stone('stump', 189.4, -327, 2.6, 1.1),
  stone('block', 199.6, -309.4, 2.2, 0.95),
  stone('stump', 196.2, -311.2, 1.1),
  stone('tower', 203.4, -311.8, 3.3, 1.05),
  stone('block', 163.4, -324.2, 0.9),
  stone('den', 176, -337.6, 0.5),
  stone('den', 186.4, -337.9, 2.9, 1.08),
  stone('den', 197.4, -336.4, 4.4, 0.95)
]

export const topOf = ({ shape, x, z, size }: Stone, ground: { height(x: number, z: number): number }) => ground.height(x, z) + SHAPES[shape].tall * size
