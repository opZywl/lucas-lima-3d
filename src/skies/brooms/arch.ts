export const LAMPS = 7
const OPEN = 1.43
const FOOT = 1.25

export interface Arch {
  x: number
  y: number
  z: number
  yaw: number
  half: number
  top: number
}

export const lampAt = ({ x, y, z, yaw, half, top }: Arch, i: number, out: Float32Array | number[] = [0, 0, 0]) => {
  const angle = (i / (LAMPS - 1)) * 2 * OPEN - OPEN
  const side = Math.sin(angle) * half
  out[0] = x + Math.cos(yaw) * side
  out[1] = y + FOOT + (top - FOOT) * Math.sqrt(Math.max(0, Math.cos(angle)))
  out[2] = z - Math.sin(yaw) * side
  return out
}
