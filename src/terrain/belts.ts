import * as THREE from 'three/webgpu'
import { Sight } from '../core/sight.ts'

const WEDGES = 16
const FLOOR = -70
const ROOF = 170

export interface Belt {
  geometry: THREE.BufferGeometry
  aim: ((camera: THREE.Camera) => void) | null
}

export function arc(seen: ArrayLike<number | boolean>): [number, number] {
  const { length } = seen
  let first = 0
  let gap = 0
  for (let start = 0; start < length; start++) {
    let run = 0
    while (run < length && !seen[(start + run) % length]) run++
    if (run <= gap) continue
    gap = run
    first = (start + run) % length
  }
  return [first, length - gap]
}

export function weave(cells: number, hole: number) {
  const side = cells + 1
  const half = cells / 2
  const wedges: number[][] = Array.from({ length: WEDGES }, () => [])
  const boxes = new Float32Array(WEDGES * 4)
  for (let i = 0; i < WEDGES; i++) boxes.set([Infinity, Infinity, -Infinity, -Infinity], i * 4)
  for (let row = 0; row < cells; row++)
    for (let column = 0; column < cells; column++) {
      const x = column - half
      const z = row - half
      if (Math.max(Math.abs(x + 0.5), Math.abs(z + 0.5)) < hole / 2) continue
      const wedge = Math.floor((Math.atan2(z + 0.5, x + 0.5) / (Math.PI * 2) + 1) * WEDGES) % WEDGES
      const a = row * side + column
      const c = a + side
      wedges[wedge].push(a, c, a + 1, a + 1, c, c + 1)
      const at = wedge * 4
      boxes[at] = Math.min(boxes[at], x - 1)
      boxes[at + 1] = Math.min(boxes[at + 1], z - 1)
      boxes[at + 2] = Math.max(boxes[at + 2], x + 2)
      boxes[at + 3] = Math.max(boxes[at + 3], z + 2)
    }
  const starts = [0]
  const laps = [...wedges, ...wedges]
  for (const { length } of laps) starts.push(starts[starts.length - 1] + length)
  const index = new (side * side > 65535 ? Uint32Array : Uint16Array)(starts[starts.length - 1])
  laps.forEach((wedge, i) => index.set(wedge, starts[i]))
  return { index, starts, boxes }
}

function sheet(cells: number, spacing: number) {
  const side = cells + 1
  const half = cells / 2
  const positions = new Float32Array(side * side * 3)
  const up = new Float32Array(side * side * 3)
  for (let i = 0; i < side * side; i++) {
    positions[i * 3] = ((i % side) - half) * spacing
    positions[i * 3 + 2] = (Math.floor(i / side) - half) * spacing
    up[i * 3 + 1] = 1
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('spacing', new THREE.BufferAttribute(new Float32Array(side * side).fill(spacing), 1))
  geometry.setAttribute('reach', new THREE.BufferAttribute(new Float32Array(side * side).fill(half * spacing), 1))
  geometry.setAttribute('normal', new THREE.BufferAttribute(up, 3))
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 5000)
  return geometry
}

export function belts(cells: number, levels: number, center: THREE.Vector2): Belt[] {
  const sight = new Sight()
  const seen = new Uint8Array(WEDGES)
  const made: Belt[] = []
  const core = cells / 4
  for (let level = 0; level < levels; level++) {
    const spacing = 2 ** level
    const { index, starts, boxes } = weave(cells, level ? cells / 2 : core)
    const geometry = sheet(cells, spacing)
    geometry.setIndex(new THREE.BufferAttribute(index, 1))
    const aim = (camera: THREE.Camera) => {
      sight.aim(camera)
      for (let i = 0; i < WEDGES; i++) {
        const [x0, z0, x1, z1] = [boxes[i * 4], boxes[i * 4 + 1], boxes[i * 4 + 2], boxes[i * 4 + 3]]
        seen[i] = sight.meets(center.x + x0 * spacing, FLOOR, center.y + z0 * spacing, center.x + x1 * spacing, ROOF, center.y + z1 * spacing) ? 1 : 0
      }
      const [first, count] = arc(seen)
      geometry.setDrawRange(starts[first], Math.max(3, starts[first + count] - starts[first]))
    }
    made.push({ geometry, aim })
    if (level) continue
    const middle = new THREE.BufferGeometry()
    for (const name of Object.keys(geometry.attributes)) middle.setAttribute(name, geometry.attributes[name])
    const side = cells + 1
    const from = (cells - core) / 2
    const quads: number[] = []
    for (let row = from; row < from + core; row++)
      for (let column = from; column < from + core; column++) {
        const a = row * side + column
        quads.push(a, a + side, a + 1, a + 1, a + side, a + side + 1)
      }
    middle.setIndex(new THREE.BufferAttribute(new (side * side > 65535 ? Uint32Array : Uint16Array)(quads), 1))
    middle.boundingSphere = geometry.boundingSphere
    made.unshift({ geometry: middle, aim: null })
  }
  return made
}
