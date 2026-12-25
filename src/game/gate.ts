export interface Spot3 {
  x: number
  y: number
  z: number
}

export interface Gate {
  at: Spot3
  yaw: number
  width: number
  height: number
}

export const facing = (yaw: number) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) })

export function crossing(gate: Gate, before: Spot3, now: Spot3): -1 | 0 | 1 {
  const f = facing(gate.yaw)
  const a = (before.x - gate.at.x) * f.x + (before.z - gate.at.z) * f.z
  const b = (now.x - gate.at.x) * f.x + (now.z - gate.at.z) * f.z
  if (a === b || a > 0 === b > 0) return 0
  const t = a / (a - b)
  const x = before.x + (now.x - before.x) * t - gate.at.x
  const y = before.y + (now.y - before.y) * t - gate.at.y
  const z = before.z + (now.z - before.z) * t - gate.at.z
  const aside = x * -f.z + z * f.x
  if (Math.abs(aside) > gate.width / 2 || y < -1.5 || y > gate.height) return 0
  return b > a ? 1 : -1
}
