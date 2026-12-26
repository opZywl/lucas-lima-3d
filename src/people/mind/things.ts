import { axesOf } from './solids.ts'

interface Spot {
  x: number
  y: number
  z: number
}

interface Form {
  halfExtents?: Spot
  radius?: number
  halfHeight?: number
  vertices?: ArrayLike<number>
}

export interface Shell {
  numColliders(): number
  collider(i: number): {
    readonly shape: object
    translationWrtParent(): Spot | null
    rotationWrtParent(): (Spot & { w: number }) | null
    clearShapeCache?(): void
  }
}

export interface Things {
  readonly count: number
  readonly ids: readonly string[]
  readonly pose: Float32Array
  readonly stirring?: boolean
  readonly masses?: ArrayLike<number>
  readonly bodies?: readonly Shell[]
  off?(index: number): boolean
  kick?(index: number, impulse: Spot): void
}

export const POSE = 7
export const FORM = 6
const HOLLOW = 0.32
const BROAD = 1.2

const reachOf = ({ halfExtents, radius = 0.3, halfHeight = radius, vertices }: Form, axes: number[][], k: number): [number, number] => {
  if (vertices) {
    let [low, high] = [Infinity, -Infinity]
    for (let v = 0; v < vertices.length; v += 3) {
      const side = vertices[v] * axes[0][k] + vertices[v + 1] * axes[1][k] + vertices[v + 2] * axes[2][k]
      low = Math.min(low, side)
      high = Math.max(high, side)
    }
    return [low, high]
  }
  const half = halfExtents ? [halfExtents.x, halfExtents.y, halfExtents.z] : [radius, halfHeight, radius]
  const reach = half[0] * Math.abs(axes[0][k]) + half[1] * Math.abs(axes[1][k]) + half[2] * Math.abs(axes[2][k])
  return [-reach, reach]
}

export const measure = (shell: Shell): Float32Array => {
  const boxes: number[][] = []
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  let filled = 0
  for (let i = 0; i < shell.numColliders(); i++) {
    const collider = shell.collider(i)
    const at = collider.translationWrtParent()
    const turn = collider.rotationWrtParent()
    const axes = axesOf(turn ? [turn.x, turn.y, turn.z, turn.w] : [0, 0, 0, 1])
    const middle = at ? [at.x, at.y, at.z] : [0, 0, 0]
    const box: number[] = []
    let volume = 1
    for (let k = 0; k < 3; k++) {
      const [from, to] = reachOf(collider.shape as Form, axes, k)
      low[k] = Math.min(low[k], middle[k] + from)
      high[k] = Math.max(high[k], middle[k] + to)
      box[k] = middle[k] + (from + to) / 2
      box[k + 3] = (to - from) / 2
      volume *= to - from
    }
    filled += volume
    boxes.push(box)
    collider.clearShapeCache?.()
  }
  const size = low.map((v, k) => high[k] - v)
  const hollow = boxes.length > 1 && filled < size[0] * size[1] * size[2] * HOLLOW && Math.max(size[0], size[2]) > BROAD
  return new Float32Array(hollow ? boxes.flat() : [...low.map((v, k) => (v + high[k]) / 2), ...size.map((v) => v / 2)])
}
