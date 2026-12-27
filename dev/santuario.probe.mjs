import { openRig, CENTRE } from './santuario.rig.ts'
import { Ray } from '@dimforge/rapier3d-compat'
const rig = await openRig()
await rig.ready()
const { world } = rig.physics
rig.step()
const cast = (x, y, z, dx, dy, dz, far = 40) => {
  const l = Math.hypot(dx, dy, dz)
  const hit = world.castRayAndGetNormal(new Ray({ x: x + CENTRE.x, y, z: z + CENTRE.z }, { x: dx / l, y: dy / l, z: dz / l }), far, true, undefined, undefined, undefined, rig.vehicle.body)
  return hit ? `${(hit.timeOfImpact ?? hit.toi).toFixed(1)}(n${hit.normal.y.toFixed(2)})` : '-'
}
const spots = JSON.parse(process.argv[2])
for (const [x, y, z] of spots) {
  const line = []
  for (let a = 0; a < 360; a += 45) line.push(`${a}:${cast(x, y, z, Math.cos((a * Math.PI) / 180), 0, Math.sin((a * Math.PI) / 180))}`)
  console.log(`(${x},${y},${z}) r${Math.hypot(x, z).toFixed(1)} ang${((Math.atan2(z, x) * 180) / Math.PI).toFixed(0)} cima ${cast(x, y, z, 0, 1, 0)} baixo ${cast(x, y, z, 0, -1, 0)} | ${line.join(' ')}`)
}
process.exit(0)
