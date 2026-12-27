import { openRig, CENTRE } from './santuario.rig.ts'
import { Ray } from '@dimforge/rapier3d-compat'
const rig = await openRig()
await rig.ready()
const { world } = rig.physics
rig.step()
const start = Number(process.argv[2] ?? 26.3)
const highs = [-1.4, -0.5, 0.3, 1.1, 1.9, 2.7]
const cast = (x, y, z, dx, dy, dz, far = 30) => {
  const hit = world.castRay(new Ray({ x: x + CENTRE.x, y, z: z + CENTRE.z }, { x: dx, y: dy, z: dz }), far, true, undefined, undefined, undefined, rig.vehicle.body)
  return hit ? (hit.timeOfImpact ?? hit.toi) : null
}
console.log('ang  ' + highs.map((h) => `y${h}`.padStart(6)).join(''))
for (let deg = 0; deg < 360; deg += 6) {
  const a = (deg * Math.PI) / 180
  const [c, s] = [Math.cos(a), Math.sin(a)]
  const row = highs.map((y) => { const d = cast(c * start, y, s * start, c, 0, s); return (d === null ? '-' : (start + d).toFixed(1)).padStart(6) })
  const roof = []
  for (let r = 27; r < 42; r += 1) { const up = cast(c * r, -0.4, s * r, 0, 1, 0); roof.push(up === null ? ' .' : up - 0.4 < 2.4 ? String(Math.max(0, Math.round((up - 0.4) * 10))).padStart(2, '0') : ' .') }
  console.log(String(deg).padStart(3) + '  ' + row.join('') + '   ' + roof.join(' '))
}
process.exit(0)
