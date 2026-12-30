import { WebGPUCoordinateSystem, type PerspectiveCamera, type Quaternion } from 'three/webgpu'

const { abs, min } = Math
const LEAN = 0.56
const AHEAD = 0.37
const SLACK = 0.12
const BOXES = [
  { wide: 1.06, low: -0.35, high: 1.3, front: -2.04, back: 2.04 },
  { wide: 0.75, low: 1.3, high: 2.85, front: -0.9, back: 1.98 },
  { wide: 1.17, low: 1.3, high: 3.1, front: -0.9, back: 1.07 }
]
const FLOATS = [...BOXES, { wide: 1.75, low: -0.5, high: 1.3, front: -2.75, back: 3.25 }]

export const leanOf = (down: number) => min(LEAN, down + AHEAD)

export const bulkOf = ({ x, y, z, w }: Quaternion, nx: number, ny: number, nz: number, afloat = false) => {
  const a = 2 * (z * ny - y * nz)
  const b = 2 * (x * nz - z * nx)
  const c = 2 * (y * nx - x * ny)
  const right = nx + w * a + z * b - y * c
  const up = ny + w * b + x * c - z * a
  const back = nz + w * c + y * a - x * b
  let least = 0
  for (const box of afloat ? FLOATS : BOXES) least = min(least, min(up * box.low, up * box.high) + min(back * box.front, back * box.back) - abs(right) * box.wide)
  return least - SLACK
}

export const slant = (camera: PerspectiveCamera, nx: number, ny: number, nz: number, deep: number) => {
  const e = camera.matrixWorld.elements
  const m = camera.projectionMatrix.elements
  const a = nx * e[0] + ny * e[1] + nz * e[2]
  const b = nx * e[4] + ny * e[5] + nz * e[6]
  const c = nx * e[8] + ny * e[9] + nz * e[10]
  const half = camera.coordinateSystem === WebGPUCoordinateSystem
  const k = (half ? 1 : 2) / (abs(a / m[0]) + abs(b / m[5]) - c)
  m[2] = a * k
  m[6] = b * k
  m[10] = c * k + (half ? 0 : 1)
  m[14] = -deep * k
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
}
