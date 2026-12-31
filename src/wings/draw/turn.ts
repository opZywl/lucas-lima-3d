import type { Puppet } from '../../life/skin/puppet.ts'

export function twist(puppet: Puppet, bone: number, x: number, y: number, z: number) {
  const angle = Math.sqrt(x * x + y * y + z * z)
  if (bone < 0 || angle < 1e-6) return
  const s = Math.sin(angle / 2) / angle
  const ax = x * s
  const ay = y * s
  const az = z * s
  const aw = Math.cos(angle / 2)
  const { q } = puppet
  const i = bone * 4
  const bx = q[i]
  const by = q[i + 1]
  const bz = q[i + 2]
  const bw = q[i + 3]
  q[i] = aw * bx + ax * bw + ay * bz - az * by
  q[i + 1] = aw * by - ax * bz + ay * bw + az * bx
  q[i + 2] = aw * bz + ax * by - ay * bx + az * bw
  q[i + 3] = aw * bw - ax * bx - ay * by - az * bz
}
