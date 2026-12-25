import type { DynamicSpec, StaticSpec } from '../src/physics/world.ts'
import type { DriveInput } from '../src/physics/vehicle.ts'
import type { Vector3 } from 'three/webgpu'
import type { Ground, Surface } from '../src/types.ts'

export interface GroundOptions {
  height?: (x: number, z: number) => number
  surface?: (x: number, z: number) => Surface
  water?: (x: number, z: number) => number
}

export const createGround = ({ height = () => 0, surface = () => 'asphalt', water = () => -Infinity }: GroundOptions, blank: () => Vector3): Ground => ({
  height,
  surface,
  water,
  normal(x, z, out = blank()) {
    const r = 0.5
    return out.set(height(x - r, z) - height(x + r, z), 2 * r, height(x, z - r) - height(x, z + r)).normalize()
  }
})

export const sampleHeights = (ground: Ground, size: number, cell: number) => {
  const side = Math.round(size / cell) + 1
  const heights = new Float32Array(side * side)
  for (let row = 0; row < side; row++) for (let column = 0; column < side; column++) heights[row * side + column] = ground.height((column / (side - 1) - 0.5) * size, (row / (side - 1) - 0.5) * size)
  return { heights, columns: side, rows: side, sizeX: size, sizeZ: size }
}

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const inside = (v: number, a: number, b: number, edge = 2) => smooth(a - edge, a, v) * (1 - smooth(b, b + edge, v))

const SLOPE = Math.tan((32 * Math.PI) / 180)
const WATER = -0.5

const height = (x: number, z: number) => {
  const hill = 13 * Math.exp(-(((x + 95) / 26) ** 2 + ((z + 75) / 26) ** 2))
  const climb = Math.min(12, Math.max(0, -z - 60)) * SLOPE * 0.999 * inside(x, 42, 60, 9) * (1 - smooth(-112, -150, z))
  const wash = 0.1 * (1 + Math.sin((z * Math.PI * 2) / 3.2)) * inside(x, -26, -14, 2) * inside(z, -72, -30, 3)
  const rough = (0.34 * Math.sin(x * 0.72 + 1) * Math.cos(z * 0.63) + 0.2 * Math.sin(x * 1.31 - z * 0.9) + 0.22 * Math.sin(z * 1.1 + 2)) * inside(x, -128, -62, 8) * inside(z, 22, 108, 8)
  const away = Math.hypot(x - 85, z - 70)
  const pool = -4 * (1 - smooth(10, 34, away))
  return hill + climb + wash + rough + pool
}

const surface = (x: number, z: number): Surface => {
  if (Math.hypot(x - 85, z - 70) < 34) return Math.hypot(x - 85, z - 70) < 22 ? 'wetsand' : 'sand'
  if (Math.hypot(x + 95, z + 75) < 48) return 'dirt'
  if (x > 32 && x < 70 && z < -52) return 'dirt'
  if (x > 12 && x < 46 && z > 14 && z < 62) return 'ice'
  if (x > -132 && x < -58 && z > 18 && z < 112) return 'grass'
  if (x > -56 && x < -30 && z > 30 && z < 110) return 'snow'
  return 'asphalt'
}

export const TRACK: GroundOptions & { size: number; cell: number } = {
  size: 320,
  cell: 1,
  height,
  surface,
  water: (x, z) => (Math.hypot(x - 85, z - 70) < 34 ? WATER : -Infinity)
}

const wedge = (x: number, z: number, width: number, length: number, rise: number, surface: Surface = 'wood'): StaticSpec => ({
  shape: 'hull',
  at: [x, 0, z],
  points: [-width / 2, -0.4, 0, width / 2, -0.4, 0, -width / 2, 0, 0, width / 2, 0, 0, -width / 2, -0.4, -length, width / 2, -0.4, -length, -width / 2, rise, -length, width / 2, rise, -length],
  surface
})

export const STATICS: StaticSpec[] = [
  wedge(0, -30, 5, 9, 1.9),
  wedge(-8, -30, 5, 6, 0.8),
  { shape: 'box', at: [0, 0.5, 26], half: [9, 0.5, 5], surface: 'stone' },
  ...Array.from({ length: 5 }, (_, i): StaticSpec => ({ shape: 'box', at: [0, 0.1 + i * 0.2 - 0.5, 33.6 - i * 0.6], half: [9, 0.5, 2.6], surface: 'stone' })),
  ...Array.from({ length: 6 }, (_, i): StaticSpec => ({ shape: 'cylinder', at: [18, 0.03, -20 - i * 4], quat: [0, 0, Math.SQRT1_2, Math.SQRT1_2], radius: 0.13, height: 6, surface: 'asphalt' })),
  { shape: 'box', at: [30, -0.41, -30], half: [5, 0.59, 14], surface: 'stone' },
  { shape: 'box', at: [-34, 1.25, 0], half: [0.25, 1.25, 16], surface: 'stone' },
  { shape: 'box', at: [-44, 1.25, -16], half: [10, 1.25, 0.25], surface: 'stone' },
  ...Array.from({ length: 7 }, (_, i): StaticSpec => ({ shape: 'cylinder', at: [10 + i * 7, 1.5, 6 + (i % 2) * 3], radius: 0.12, height: 3, surface: 'metal', slender: true })),
  { shape: 'ball', at: [-22, 0.1, 40], radius: 0.8, surface: 'stone' },
  { shape: 'ball', at: [-19, -0.1, 44], radius: 0.6, surface: 'stone' }
]

const crates = (x: number, z: number, wide: number, tall: number, size = 0.8): DynamicSpec[] => {
  const list: DynamicSpec[] = []
  for (let level = 0; level < tall; level++)
    for (let i = 0; i < wide - level; i++)
      list.push({
        id: `crate-${x}-${z}-${level}-${i}`,
        shape: 'box',
        half: [size / 2, size / 2, size / 2],
        at: [x + (i - (wide - level - 1) / 2) * (size + 0.02), size / 2 + level * size, z],
        mass: 22,
        impact: 'wood'
      })
  return list
}

export const DYNAMICS: DynamicSpec[] = [
  ...crates(-4, -96, 7, 7),
  ...crates(12, -84, 5, 5),
  { id: 'ball', shape: 'ball', radius: 0.9, at: [-6, 0.9, 10], mass: 14, impact: 'ball', restitution: 0.75, friction: 0.7 },
  { id: 'football', shape: 'ball', radius: 0.35, at: [6, 0.35, -8], mass: 1.2, impact: 'ball', restitution: 0.7 },
  ...Array.from({ length: 10 }, (_, i): DynamicSpec => {
    const row = Math.floor((Math.sqrt(8 * i + 1) - 1) / 2)
    const seat = i - (row * (row + 1)) / 2
    return { id: `pin-${i}`, shape: 'cylinder', radius: 0.22, height: 1.4, at: [-20 + (seat - row / 2) * 1.1, 0.7, -100 - row * 0.95], mass: 9, impact: 'plastic' }
  }),
  ...Array.from({ length: 8 }, (_, i): DynamicSpec => ({ id: `barrel-${i}`, shape: 'cylinder', radius: 0.3, height: 0.9, at: [80 + (i % 4) * 2.4, 0.4, 62 + Math.floor(i / 4) * 5], mass: 24, impact: i % 2 ? 'plastic' : 'wood', sleeping: false })),
  { id: 'platform', shape: 'box', half: [2.2, 0.14, 1.6], at: [30, 0.32, -3], mass: 320, impact: 'wood' }
]

type Plan = { from: { x: number; z: number; yaw: number; kmh?: number }; seconds: number; drive(time: number, speed: number, x: number, z: number, yaw: number): Partial<DriveInput> }

const hold = (speed: number, kmh: number) => ({ throttle: Math.min(1, Math.max(0, (kmh - speed * 3.6) * 0.14)), brake: speed * 3.6 > kmh + 12 ? 0.5 : 0 })

const toward = (x: number, z: number, yaw: number, tx: number, tz: number) => {
  let turn = yaw - Math.atan2(-(tx - x), -(tz - z))
  while (turn > Math.PI) turn -= Math.PI * 2
  while (turn < -Math.PI) turn += Math.PI * 2
  return Math.max(-1, Math.min(1, turn * 2.4))
}

const TOUR: [number, number, number][] = [
  [0, -20, 60], [0, -50, 60], [-4, -90, 70], [-40, -118, 50], [-95, -75, 45], [-100, -20, 60], [-95, 40, 45], [-80, 90, 45], [-43, 95, 40], [-40, 62, 32], [-10, 56, 40], [28, 52, 50], [30, 20, 50], [62, 60, 45], [70, 20, 50], [50, -20, 60], [50, -70, 60], [51, -100, 40], [100, -130, 50], [110, -40, 80], [40, 0, 60], [0, 45, 45], [0, 10, 40]
]
let leg = 0
let stuck = 0
let back = 0
let clock = 0

export const PLANS: Record<string, Plan> = {
  sprint: { from: { x: 20, z: 140, yaw: 0 }, seconds: 9, drive: () => ({ throttle: 1 }) },
  jump: { from: { x: 0, z: 8, yaw: 0, kmh: 62 }, seconds: 3.6, drive: (_t, v) => hold(v, 64) },
  crates: { from: { x: -4, z: -60, yaw: 0, kmh: 60 }, seconds: 3.4, drive: (_t, v) => hold(v, 62) },
  pins: { from: { x: -20, z: -78, yaw: 0, kmh: 45 }, seconds: 3, drive: (_t, v) => hold(v, 48) },
  drift: { from: { x: 0, z: 130, yaw: 0, kmh: 70 }, seconds: 3.4, drive: (t) => (t < 0.35 ? { throttle: 0.6 } : t < 1.25 ? { steer: -1, handbrake: 1 } : { throttle: 0.9, steer: t < 2 ? -0.4 : 0 }) },
  dirt: { from: { x: -95, z: -28, yaw: 0, kmh: 55 }, seconds: 5, drive: (t) => ({ throttle: 1, steer: t < 0.6 ? 0 : t < 2.8 ? 1 : -0.8 }) },
  climb: { from: { x: 51, z: -36, yaw: 0 }, seconds: 8, drive: () => ({ throttle: 1 }) },
  ice: { from: { x: 29, z: 72, yaw: 0, kmh: 45 }, seconds: 4, drive: (t, v) => ({ ...hold(v, 50), steer: t > 0.9 && t < 2.2 ? 1 : 0 }) },
  water: { from: { x: 85, z: 18, yaw: Math.PI, kmh: 45 }, seconds: 7, drive: (_t, v) => hold(v, 50) },
  wall: { from: { x: -28, z: 10, yaw: 0.5, kmh: 60 }, seconds: 3, drive: () => ({ throttle: 0.6 }) },
  kerb: { from: { x: 30, z: 4, yaw: 0, kmh: 50 }, seconds: 3, drive: (_t, v) => hold(v, 50) },
  stairs: { from: { x: 0, z: 58, yaw: 0, kmh: 20 }, seconds: 5, drive: (_t, v) => hold(v, 24) },
  bumps: { from: { x: -20, z: -20, yaw: 0, kmh: 55 }, seconds: 3.5, drive: (_t, v) => hold(v, 55) },
  rough: { from: { x: -95, z: 112, yaw: 0, kmh: 40 }, seconds: 6, drive: (t, v) => ({ ...hold(v, 45), steer: Math.sin(t * 1.4) * 0.5 }) },
  roll: { from: { x: 0, z: 130, yaw: 0 }, seconds: 6, drive: () => ({}) },
  tour: {
    from: { x: 0, z: 10, yaw: 0 },
    seconds: 150,
    drive: (t, v, x, z, yaw) => {
      if (t === 0) leg = stuck = back = clock = 0
      const dt = t - clock
      clock = t
      const [tx, tz, kmh] = TOUR[leg % TOUR.length]
      if (Math.hypot(tx - x, tz - z) < 9) leg++
      stuck = Math.abs(v) < 0.8 && t > 2 ? stuck + dt : 0
      if (stuck > 0.9) back = 2.2
      back -= dt
      const steer = toward(x, z, yaw, tx, tz)
      return back > 0 ? { brake: 1, steer: -Math.sign(steer || 1) } : { ...hold(v, kmh), steer }
    }
  }
}
