import lair from '../../shared/lair.json' with { type: 'json' }

export const SPAN = 164
export const MIDDLE = 120
export const CENTRE = { x: lair.centre[0], y: MIDDLE, z: lair.centre[1] } as const
export const FLOOR = lair.floor
export const TURN = lair.yaw - Math.PI
const [c, s] = [Math.cos(TURN), Math.sin(TURN)]
const { foot } = lair
const WIDEST = Math.max(...foot)

export const outward = (u: number, v: number): [number, number] => [CENTRE.x + u * c + v * s, CENTRE.z - u * s + v * c]
export const inward = (x: number, z: number): [number, number] => {
  const dx = x - CENTRE.x
  const dz = z - CENTRE.z
  return [dx * c - dz * s, dx * s + dz * c]
}

export const footprint = (x: number, z: number, margin = 0) => {
  const dx = x - CENTRE.x
  const dz = z - CENTRE.z
  const far = Math.hypot(dx, dz)
  if (far > WIDEST + margin) return false
  const turn = (Math.atan2(dz, dx) / (Math.PI * 2) + 1) * foot.length
  const at = Math.floor(turn)
  const share = turn - at
  return far < foot[at % foot.length] * (1 - share) + foot[(at + 1) % foot.length] * share + margin
}
