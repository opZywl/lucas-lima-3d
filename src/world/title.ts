import { CENTRE, FLOOR, TURN } from '../blast/name.ts'

type Point = readonly [number, number, number]

export interface Shot {
  eye: Point
  look: Point
  fov: number
}

const HALF = 11.8
const TALL = 3.4
const AIR = 1.06
const WIDE: Shot = { eye: [0.1, 20.8, 62.4], look: [-0.3, 15.9, 38], fov: 42 }
const SLIM: Shot = { eye: [0, 44, 84], look: [-0.2, 14.6, 38], fov: 50 }

export const CORNERS: Point[] = [-HALF, HALF].flatMap((along) => [FLOOR, FLOOR + TALL].map((y): Point => [CENTRE.x + Math.cos(TURN) * along, y, CENTRE.z + Math.sin(TURN) * along]))

export const spread = ({ eye, look }: Shot, [x, y, z]: Point) => {
  const ahead = [look[0] - eye[0], look[1] - eye[1], look[2] - eye[2]]
  const far = Math.hypot(ahead[0], ahead[1], ahead[2])
  const flat = Math.hypot(ahead[0], ahead[2])
  const depth = ((x - eye[0]) * ahead[0] + (y - eye[1]) * ahead[1] + (z - eye[2]) * ahead[2]) / far
  return Math.abs((z - eye[2]) * ahead[0] - (x - eye[0]) * ahead[2]) / flat / depth
}

export const titleShot = (aspect: number): Shot => {
  const shot = aspect > 1.1 ? WIDE : SLIM
  const most = Math.max(...CORNERS.map((corner) => spread(shot, corner)))
  return { ...shot, fov: Math.max(shot.fov, (Math.atan((most * AIR) / aspect) * 360) / Math.PI) }
}
